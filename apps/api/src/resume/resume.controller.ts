import { BadRequestException, Body, Controller, Get, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { z } from 'zod';
import { parse } from '../common/parse.js';
import { ResumeService } from './resume.service.js';

const textBody = z.object({ text: z.string().max(50_000) });

@Controller('resume')
export class ResumeController {
  constructor(private readonly resume: ResumeService) {}

  @Get()
  list() {
    return this.resume.list();
  }

  // Memory storage: the PDF is parsed and discarded, never written to disk.
  @Post('pdf')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  async pdf(@UploadedFile() file?: Express.Multer.File) {
    if (!file || file.buffer.subarray(0, 5).toString() !== '%PDF-') {
      throw new BadRequestException('Upload a PDF file (max 5 MB)');
    }
    return this.resume.ingest(await this.resume.textFromPdf(file.buffer));
  }

  @Post('text')
  text(@Body() body: unknown) {
    return this.resume.ingest(parse(textBody, body).text);
  }
}
