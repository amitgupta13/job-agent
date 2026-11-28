import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AnalysisController } from './analysis/analysis.controller.js';
import { AnalysisService } from './analysis/analysis.service.js';
import { ApplicationsController } from './applications/applications.controller.js';
import { dataSourceOptions } from './database/data-source.js';
import { LlmService } from './llm/llm.service.js';
import { ResumeController } from './resume/resume.controller.js';
import { ResumeService } from './resume/resume.service.js';

@Module({
  imports: [TypeOrmModule.forRoot(dataSourceOptions)],
  controllers: [ResumeController, AnalysisController, ApplicationsController],
  providers: [LlmService, ResumeService, AnalysisService],
})
export class AppModule {}
