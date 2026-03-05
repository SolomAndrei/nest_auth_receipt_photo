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
    this.logger.log(`👤 Запрос на сохранение чека от: ${user.email}`);

    const savedData = await this.receiptService.saveReceipt(
      receiptData,
      user.userId,
    );

    return {
      message: 'Чек успешно сохранен в базу!',
      data: savedData,
    };
  }
}
