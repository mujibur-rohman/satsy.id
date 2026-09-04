import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Item } from '../../database/entities/index.js';
import { ItemsRepository } from './items.repository.js';

/**
 * Exports the repository but not `TypeOrmModule`, so the raw `Repository<Item>`
 * stays inside this module and every other module has to go through the
 * scoped one.
 */
@Module({
  imports: [TypeOrmModule.forFeature([Item])],
  providers: [ItemsRepository],
  exports: [ItemsRepository],
})
export class ItemsModule {}
