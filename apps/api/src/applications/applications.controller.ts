import { Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Patch } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { parse } from '../common/parse.js';
import { Application, APPLICATION_STATUSES } from '../database/entities.js';

const update = z.object({
  status: z.enum(APPLICATION_STATUSES).optional(),
  followUpAt: z.iso.date().nullable().optional(),
});

@Controller('applications')
export class ApplicationsController {
  constructor(private readonly db: DataSource) {}

  /** `due` is decided by the database date, so no scheduler is needed. */
  @Get()
  async list() {
    const repo = this.db.getRepository(Application);
    const [{ today }] = await this.db.query('SELECT current_date::text AS today');
    const rows = await repo.find({ order: { followUpAt: { direction: 'ASC', nulls: 'LAST' }, createdAt: 'DESC' } });
    return rows.map(({ sourceText, sourceHash, ...a }) => ({
      ...a,
      due: a.status !== 'closed' && a.followUpAt !== null && a.followUpAt <= today,
    }));
  }

  @Patch(':id')
  async patch(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const changes = parse(update, body);
    const repo = this.db.getRepository(Application);
    const application = await repo.findOneBy({ id });
    if (!application) throw new NotFoundException('Application not found');
    return repo.save(Object.assign(application, changes));
  }
}
