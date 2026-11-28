import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { z } from 'zod';
import { parse } from '../common/parse.js';
import { AnalysisService } from './analysis.service.js';
import { requirementSchema } from './graph/types.js';

const startBody = z.object({
  text: z.string().trim().min(30, 'Paste the full job post or message').max(15_000),
  force: z.boolean().optional(),
  manual: z
    .object({
      company: z.string().trim().min(1).max(200),
      role: z.string().trim().min(1).max(200),
      requirements: z.array(requirementSchema).min(1).max(20),
    })
    .optional(),
});

const reviewBody = z.object({
  action: z.enum(['approve', 'reject']),
  reply: z.string().max(5_000).optional(),
  followUpDays: z.number().int().min(0).max(365).optional(),
});

@Controller('analyses')
export class AnalysisController {
  constructor(private readonly analyses: AnalysisService) {}

  @Post()
  @HttpCode(202)
  start(@Body() body: unknown) {
    const { text, force, manual } = parse(startBody, body);
    return this.analyses.start(text, { force, manual: manual && { ...manual, isJobRelated: true } });
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.analyses.get(id);
  }

  @Post(':id/review')
  @HttpCode(204)
  review(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.analyses.review(id, parse(reviewBody, body));
  }

  @Post(':id/retry')
  @HttpCode(202)
  retry(@Param('id', ParseUUIDPipe) id: string) {
    return this.analyses.retry(id);
  }
}
