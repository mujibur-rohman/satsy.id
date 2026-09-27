import { Module } from '@nestjs/common';
import { GroupsModule } from './groups.module.js';
import { GroupsProcessor } from './groups.processor.js';

@Module({ imports: [GroupsModule], providers: [GroupsProcessor] })
export class GroupsWorkerModule {}
