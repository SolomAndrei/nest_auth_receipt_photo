import { Module } from '@nestjs/common';
import { ReceiptService } from './receipt.service';
import { ReceiptController } from './receipt.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { TagModule } from '../tag/tag.module';

@Module({
  imports: [PrismaModule, TagModule],
  providers: [ReceiptService],
  controllers: [ReceiptController],
})
export class ReceiptModule {}
