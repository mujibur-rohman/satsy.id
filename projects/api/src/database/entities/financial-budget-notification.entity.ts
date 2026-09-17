import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn, CreateDateColumn } from 'typeorm';
import { FinancialBudget } from './financial-budget.entity.js';
import { User } from './user.entity.js';

@Entity('financial_budget_notifications')
export class FinancialBudgetNotification {
  @PrimaryColumn('uuid') budgetId: string;
  @PrimaryColumn({ type: 'date' }) period: string;
  @PrimaryColumn({ type: 'smallint' }) threshold: number;
  @Column('uuid') userId: string;
  @ManyToOne(() => FinancialBudget, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'budget_id', foreignKeyConstraintName: 'fk_financial_budget_notifications_budget' })
  budget?: FinancialBudget;
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'fk_financial_budget_notifications_user' })
  user?: User;
  @CreateDateColumn({ type: 'timestamptz' }) sentAt: Date;
}
