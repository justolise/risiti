import { type DynamicModule, Module } from '@nestjs/common';
import { env } from '../../config/env';
import { JobsController } from './jobs.controller';
import { RemindersService } from './reminders.service';

@Module({})
export class RemindersModule {
  static register(
    demoJobsEnabled = env.DEMO_JOBS_ENABLED || env.DEMO_MODE,
  ): DynamicModule {
    return {
      module: RemindersModule,
      controllers: demoJobsEnabled ? [JobsController] : [],
      providers: [RemindersService],
      exports: [RemindersService],
    };
  }
}
