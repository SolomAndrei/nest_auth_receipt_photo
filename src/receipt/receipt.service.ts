import { GoogleGenerativeAI } from '@google/generative-ai';
import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { TagService } from '../tag/tag.service';
import { getReceiptParsingPrompt } from '../common/utils';
import { Prisma } from '@prisma/client';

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

export type TReceiptData = z.infer<typeof receiptSchema>;

@Injectable()
export class ReceiptService {
  private readonly logger = new Logger(ReceiptService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly tagService: TagService,
  ) {}

  async parseReceiptWithAI(files: Array<Express.Multer.File>, userId: string) {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        throw new Error('GEMINI_API_KEY is missing in environment variables');
      }

      // Fetch existing tags for this user from the DB
      const userTags = await this.tagService.getUserTags(userId);

      // If user has tags, use them. Otherwise, use defaults.
      const existingTagsString = userTags.map((tag) => tag.name).join(', ');

      const imageParts = files.map((file) => ({
        inlineData: {
          data: file.buffer.toString('base64'),
          mimeType: file.mimetype,
        },
      }));

      const prompt = getReceiptParsingPrompt(existingTagsString);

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
    } catch (error) {
      this.logger.error(
        `❌ Error parsing receipt with AI: ${(error as Error).message}`,
        (error as Error).stack,
      );
      if (error instanceof z.ZodError) {
        throw new BadRequestException(
          'AI returned invalid data format. Please try again.',
        );
      }

      throw new InternalServerErrorException(
        'Failed to process receipt image with AI.',
      );
    }
  }

  async saveReceipt(receiptData: unknown, userId: string) {
    try {
      this.logger.log(`💾 Saving confirmed receipt for user: ${userId}`);
      const validatedResult: TReceiptData = receiptSchema.parse(receiptData);

      const userExists = await this.prisma.user.findUnique({
        where: { id: userId },
      });
      if (!userExists) {
        this.logger.error(`User with ID ${userId} not found`);
        throw new NotFoundException('User not found. Cannot save receipt.');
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
    } catch (error) {
      this.logger.error(
        `❌ Error saving receipt for user ${userId}: ${(error as Error).message}`,
        (error as Error).stack,
      );
      if (error instanceof z.ZodError) {
        throw new BadRequestException(
          'Invalid receipt data structure provided.',
        );
      }
      throw new InternalServerErrorException(
        'Failed to save receipt to the database.',
      );
    }
  }
  async getPurchasedItems(
    userId: string,
    startDate: string,
    endDate: string,
    tagName?: string,
  ) {
    try {
      this.logger.log(
        `📊 Fetching items for user ${userId} | ${startDate} - ${endDate} | Tag: ${tagName || 'ALL'}`,
      );
      const parsedStartDate = new Date(`${startDate}T00:00:00.000Z`);
      const parsedEndDate = new Date(`${endDate}T23:59:59.999Z`);
      if (isNaN(parsedStartDate.getTime()) || isNaN(parsedEndDate.getTime())) {
        throw new BadRequestException(
          'Invalid date format. Expected YYYY-MM-DD.',
        );
      }
      const queryFilter: Prisma.ReceiptItemWhereInput = {
        receipt: {
          userId: userId,
          date: {
            gte: parsedStartDate,
            lte: parsedEndDate,
          },
        },
        ...(tagName && {
          tags: {
            some: { name: tagName },
          },
        }),
      };
      const items = await this.prisma.receiptItem.findMany({
        where: queryFilter,
        include: {
          receipt: {
            select: { date: true, storeName: true },
          },
          tags: {
            select: { id: true, name: true },
          },
        },
        orderBy: {
          receipt: { date: 'desc' },
        },
      });
      return items;
    } catch (error) {
      this.logger.error(
        `❌ Error fetching purchased items for user ${userId}: ${(error as Error).message}`,
        (error as Error).stack,
      );
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new InternalServerErrorException(
        'Failed to fetch items due to a database error.',
      );
    }
  }
}
