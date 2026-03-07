import {
  Controller,
  Post,
  UseInterceptors,
  UploadedFiles,
  UseGuards,
  Logger,
  FileTypeValidator,
  MaxFileSizeValidator,
  ParseFilePipe,
  Body,
  BadRequestException,
  Get,
  Query,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { AuthGuard } from '@nestjs/passport';
import { CurrentUser } from '../auth/current-user.decorator';
import type { TAuthUser } from '../auth/dto/jwt-payload.dto';
import { ReceiptService } from './receipt.service';
import {
  ApiOperation,
  ApiConsumes,
  ApiBody,
  ApiBearerAuth,
  ApiTags,
  ApiQuery,
} from '@nestjs/swagger';

@ApiTags('Receipts')
@Controller('receipt')
export class ReceiptController {
  private readonly logger = new Logger(ReceiptController.name);
  constructor(private readonly receiptService: ReceiptService) {}

  @Post('upload')
  @UseGuards(AuthGuard('supabase'))
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Upload and parse receipt',
    description:
      '⚠️ **HEAVY REQUEST**. It is a request to the Gemini neural network. \n\nExpected load/response time: **3-8 seconds**. \n\nFile limit: **5 MB**.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        receipts: {
          type: 'array',
          items: {
            type: 'string',
            format: 'binary',
          },
          description: 'Receipt photo (JPEG, PNG, WEBP)',
        },
      },
    },
  })
  @UseInterceptors(FilesInterceptor('receipts', 5))
  async uploadReceipt(
    @UploadedFiles(
      new ParseFilePipe({
        validators: [
          // Limit size (e.g., 5 MB)
          new MaxFileSizeValidator({ maxSize: 5 * 1024 * 1024 }),
          // Strictly check that it is an image (JPEG, PNG, WEBP)
          new FileTypeValidator({ fileType: /^image\/(jpeg|png|webp)$/ }),
        ],
        fileIsRequired: true,
      }),
    )
    files: Array<Express.Multer.File>,
    @CurrentUser() user: TAuthUser,
  ) {
    this.logger.log(
      `👤 Receipt parsing request from: ${user.email}. Files count: ${files.length}`,
    );

    const parsedData = await this.receiptService.parseReceiptWithAI(
      files,
      user.userId,
    );
    return {
      message: 'Receipt successfully parsed!',
      data: parsedData,
    };
  }

  @Post('save')
  @UseGuards(AuthGuard('supabase'))
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Сохранить подтвержденный чек',
    description:
      'Принимает JSON чека (после проверки пользователем) и сохраняет его в базу данных вместе с тегами.',
  })
  @ApiBody({
    description: 'JSON объект чека, который вернул эндпоинт /upload',
    schema: {
      example: {
        storeName: 'Tiv Taam',
        date: '2026-03-05',
        totalAmount: 120,
        items: [
          {
            name: 'Milk',
            price: 10,
            quantity: 1,
            unit: 'pc',
            tags: ['Groceries'],
          },
        ],
      },
    },
  })
  async saveConfirmedReceipt(
    @Body() receiptData: any,
    @CurrentUser() user: TAuthUser,
  ) {
    this.logger.log(`👤 Request to save receipt from: ${user.email}`);

    const savedData = await this.receiptService.saveReceipt(
      receiptData,
      user.userId,
    );

    return {
      message: 'Receipt successfully saved to the database!',
      data: savedData,
    };
  }

  @Post('upload-mock')
  @UseGuards(AuthGuard('supabase'))
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'MOCK: Upload and parse receipt',
    description:
      'Идеально для разработки фронтенда. Не вызывает ИИ, мгновенно возвращает захардкоженный JSON.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        receipts: {
          type: 'array',
          items: {
            type: 'string',
            format: 'binary',
          },
        },
      },
    },
  })
  @UseInterceptors(FilesInterceptor('receipts', 5))
  async uploadReceiptMock(
    @UploadedFiles() files: Array<Express.Multer.File>,
    @CurrentUser() user: TAuthUser,
  ) {
    this.logger.log(`👤 MOCK Receipt parsing request from: ${user.email}`);

    await new Promise((resolve) => setTimeout(resolve, 500));

    return {
      message: 'Receipt successfully parsed!',
      data: {
        storeName: 'Eastrand Group',
        date: '2026-03-04',
        totalAmount: 111.98,
        items: [
          {
            name: 'Garbage Bag',
            price: 0.1,
            quantity: 1,
            unit: 'pc',
            tags: ['Home', 'Groceries'],
          },
          {
            name: 'Litrbuki 9% Franivs Cheese',
            price: 19.62,
            quantity: 0.436,
            unit: 'kg',
            tags: ['Groceries', 'Dairy'],
          },
          {
            name: 'Chocolate Plombir Ice Cream Cup',
            price: 8,
            quantity: 1,
            unit: 'pc',
            tags: ['Sweets', 'Groceries'],
          },
          {
            name: 'Spice Mix',
            price: 10.9,
            quantity: 1,
            unit: 'pc',
            tags: ['Groceries'],
          },
          {
            name: 'Tropigal Mozzarella',
            price: 26.46,
            quantity: 0.294,
            unit: 'kg',
            tags: ['Groceries', 'Dairy'],
          },
          {
            name: 'Torimi Crab Legs',
            price: 8.9,
            quantity: 1,
            unit: 'pc',
            tags: ['Groceries', 'Seafood'],
          },
          {
            name: 'Torimi Crab Legs',
            price: 8.9,
            quantity: 1,
            unit: 'pc',
            tags: ['Groceries', 'Seafood'],
          },
          {
            name: 'Torimi Crab Legs',
            price: 8.9,
            quantity: 1,
            unit: 'pc',
            tags: ['Groceries', 'Seafood'],
          },
          {
            name: 'Torimi Crab Legs',
            price: 8.9,
            quantity: 1,
            unit: 'pc',
            tags: ['Groceries', 'Seafood'],
          },
          {
            name: 'Torimi Crab Legs',
            price: 8.9,
            quantity: 1,
            unit: 'pc',
            tags: ['Groceries', 'Seafood'],
          },
          {
            name: 'Chocolate Plombir Ice Cream Cup',
            price: 8,
            quantity: 1,
            unit: 'pc',
            tags: ['Sweets', 'Groceries'],
          },
          {
            name: 'Yifro Plombir Ice Cream Cup',
            price: 8,
            quantity: 1,
            unit: 'pc',
            tags: ['Sweets', 'Groceries'],
          },
        ],
      },
    };
  }

  @Get('items')
  @UseGuards(AuthGuard('supabase'))
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get purchased items by date range',
    description:
      'Returns a flat list of purchased items within a date range. Optionally filter by a specific tag.',
  })
  @ApiQuery({
    name: 'startDate',
    required: true,
    example: '2026-03-01',
    description: 'Format: YYYY-MM-DD',
  })
  @ApiQuery({
    name: 'endDate',
    required: true,
    example: '2026-03-31',
    description: 'Format: YYYY-MM-DD',
  })
  @ApiQuery({
    name: 'tag',
    required: false,
    description: 'Optional. Filter by exact tag name (e.g., Groceries)',
  })
  async getPurchasedItems(
    @CurrentUser() user: TAuthUser,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('tag') tag?: string,
  ) {
    this.logger.log(`👤 Request to fetch items from: ${user.email}`);

    if (!startDate || !endDate) {
      throw new BadRequestException(
        'Query parameters "startDate" and "endDate" are required.',
      );
    }
    const items = await this.receiptService.getPurchasedItems(
      user.userId,
      startDate,
      endDate,
      tag,
    );
    return {
      message: 'Items fetched successfully',
      data: items,
    };
  }
}
