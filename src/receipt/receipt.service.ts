import { GoogleGenerativeAI } from '@google/generative-ai';
import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';

const receiptSchema = z.object({
  storeName: z.string(),
  date: z.string().optional(),
  totalAmount: z.number(),
  items: z.array(
    z.object({
      name: z.string(),
      price: z.number(),
      quantity: z.number().default(1),
      unit: z.string().default('pc'),
      tags: z.array(z.string()).default([]),
    }),
  ),
});

const DEFAULT_TAGS = [
  'Groceries',
  'Alcohol',
  'Sweets',
  'Clothing',
  'Entertainment',
  'Home',
  'Pharmacy',
  'Transport',
  'Restaurants',
  'Kids',
];

export type TReceiptData = z.infer<typeof receiptSchema>;

@Injectable()
export class ReceiptService {
  private readonly logger = new Logger(ReceiptService.name);
  constructor(private readonly prisma: PrismaService) {}

  async parseReceiptWithAI(files: Array<Express.Multer.File>, userId: string) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is missing in environment variables');
    }

    // Fetch existing tags for this user from the DB
    const userTags = await this.prisma.tag.findMany({
      where: { userId: userId },
      select: { name: true },
    });

    // If user has tags, use them. Otherwise, use defaults.
    const existingTagsArray =
      userTags.length > 0 ? userTags.map((tag) => tag.name) : DEFAULT_TAGS;

    const existingTagsString = existingTagsArray.join(', ');

    const imageParts = files.map((file) => ({
      inlineData: {
        data: file.buffer.toString('base64'),
        mimeType: file.mimetype,
      },
    }));

    const prompt = `
    You are a professional automatic fiscal receipt parsing system. 
    You are provided with one or more images of the SAME long receipt. The images might overlap. 
    Your task is to combine the data, remove any duplicate items from the overlapping areas, and return ONE single valid JSON for the entire receipt.
    
    If the receipt is in Hebrew or any other language, you MUST translate the store name and all items into English.
    No text before or after JSON. Do not use markdown formatting (no \`\`\`json).

    Strict rules for the "items" array:
    1. "quantity": Quantity of the purchased item (number). For example: 1.5 for weighted items or 2 for pieces.
    2. "unit": Unit of measurement. Use strictly standardized values: "pc" (pieces/packs), "kg" (kilograms), "g" (grams), "l" (liters). Potato by weight is "kg", a pack of pasta is "pc". If not specified, write "pc".
    3. "price": Total cost of the item in the receipt (number).
    4. "tags": Array of categories (1 to 3 tags for each item).
       CRITICAL RULE FOR TAG ORDER: The FIRST tag in the array MUST be the broadest, main category (e.g., "Groceries", "Home", "Clothing"). Any subsequent tags should be more specific sub-categories (e.g., "Sweets", "Dairy", "Seafood").

       LIST OF EXISTING CATEGORIES: [${existingTagsString}].
       Your main task is to assign items to categories FROM THIS LIST to avoid duplicates.
       If none of the existing categories fit the item, you can create a new logical category (1-2 words, Capitalized).

       SPECIAL TAGGING RULES:
       - If it is beer or wine: add the tag "Alcohol".
       - If it is candy, chocolate, or cookies: add the tag "Sweets".
       - If the item is clearly intended for a child (children's clothing, school supplies, toys, Purim costume): you MUST add the tag "Vika".

    Response format:
    {
      "storeName": "Store name in English (string)",
      "date": "Purchase date YYYY-MM-DD (string)",
      "totalAmount": Total receipt amount (number),
      "items": [
        {
          "name": "Item name in English (string)",
          "price": Total price for the item (number),
          "quantity": Quantity (number),
          "unit": "Unit of measurement (string: pc/kg/g/l)",
          "tags": ["Clothing", "Vika", "Entertainment"]
        }
      ]
    }
  `;
    this.logger.log('🤖 Sending image to Gemini API...');

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

    const result = await model.generateContent([prompt, ...imageParts]);
    const responseText = result.response.text();

    this.logger.log('✅ AI response successfully received');

    const cleanedText = responseText
      .replace(/```json/g, '')
      .replace(/```/g, '')
      .trim();
    const rawParsed: unknown = JSON.parse(cleanedText);
    const validatedResult: TReceiptData = receiptSchema.parse(rawParsed);
    this.logger.log(`✅ Receipt successfully parsed, sending draft to user`);
    return validatedResult;
  }

  async saveReceipt(receiptData: unknown, userId: string) {
    this.logger.log(`💾 Saving confirmed receipt for user: ${userId}`);
    const validatedResult: TReceiptData = receiptSchema.parse(receiptData);

    const userExists = await this.prisma.user.findUnique({
      where: { id: userId },
    });
    if (!userExists) {
      this.logger.error(`User with ID ${userId} not found`);
      throw new Error('User not found. Cannot save receipt.');
    }
    const savedReceipt = await this.prisma.receipt.create({
      data: {
        storeName: validatedResult.storeName,
        date: validatedResult.date ? new Date(validatedResult.date) : null,
        totalAmount: validatedResult.totalAmount,
        userId: userId,
        items: {
          create: validatedResult.items.map((item) => ({
            name: item.name,
            price: item.price,
            quantity: item.quantity,
            unit: item.unit,
            tags: {
              connectOrCreate: item.tags.map((tagName) => ({
                where: {
                  name_userId: {
                    name: tagName,
                    userId: userId,
                  },
                },
                create: {
                  name: tagName,
                  userId: userId,
                },
              })),
            },
          })),
        },
      },
      include: {
        items: {
          include: {
            tags: true, // Return receipt with items and their tags
          },
        },
      },
    });
    this.logger.log(`✅ Receipt saved with ID: ${savedReceipt.id}`);
    return savedReceipt;
  }
}
