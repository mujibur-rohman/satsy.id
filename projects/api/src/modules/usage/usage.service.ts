import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { User, UsageCounter } from '../../database/entities/index.js';
import { inTransaction, transactionManager } from '../../database/transaction-context.js';
import { isProActive } from '../users/plan.js';
export const FREE_CAPTURES = 20;
export const TRIAL_AI_TURNS = 150;
export const PRO_AI_TURNS = 400;
export const USAGE_COPY = {
 trialLimit: 'Batas 150 giliran AI selama trial sudah tercapai. Upgrade ke Pro untuk melanjutkan.',
 fairUse: 'Pemakaianmu sudah melewati 400 giliran bulan ini. Aku tetap bantu dengan model yang lebih hemat.',
 captureLimit: 'Kuota 20 capture bulan ini sudah habis. Pesan tetap disimpan sebagai catatan. Upgrade ke Pro untuk capture berikutnya.',
};
/** Calendar months use UTC, so changing a timezone cannot reset a quota. */
export function usagePeriod(now = new Date()): string { return now.toISOString().slice(0,7)+'-01'; }
@Injectable()
export class UsageService {
 constructor(private readonly source: DataSource) {}
 async withUser<T>(id: string, work: (user: User, manager: EntityManager) => Promise<T>): Promise<T> {
  const run = async (manager: EntityManager) => {
   const user = await manager.getRepository(User).findOneOrFail({where:{id},lock:{mode:'pessimistic_write'}});
   return work(user,manager);
  };
  const manager = transactionManager();
  return manager ? run(manager) : inTransaction(this.source,run);
 }
 async summary(user: User, now = new Date()) {
  const manager = transactionManager() ?? this.source.manager;
  const counter = await manager.getRepository(UsageCounter).findOneBy({userId:user.id,period:usagePeriod(now)});
  const [trial] = await manager.query('SELECT COALESCE(SUM(trial_ai_turns),0)::integer AS used FROM usage_counters WHERE user_id=$1',[user.id]);
  return {period:usagePeriod(now), aiTurns:counter?.aiTurns??0,captures:counter?.captures??0,trialAiTurns:trial.used,
   limits:{captures:isProActive(user,now)?null:FREE_CAPTURES,trialAiTurns:TRIAL_AI_TURNS,proAiTurns:PRO_AI_TURNS}};
 }
 /** Call inside the same transaction as the persisted agent reply. */
 async consumeTurn(user: User, now = new Date()) {
  return this.withUser(user.id,async(current,manager)=> {
   const usage = await this.summary(current,now);
   const trial = current.plan==='trial' && isProActive(current,now);
   if(trial && usage.trialAiTurns>=TRIAL_AI_TURNS) return {allowed:false,cheap:false,notify:false};
   await manager.query(`INSERT INTO usage_counters(user_id,period,ai_turns,trial_ai_turns) VALUES($1,$2,1,$3)
    ON CONFLICT(user_id,period) DO UPDATE SET ai_turns=usage_counters.ai_turns+1,trial_ai_turns=usage_counters.trial_ai_turns+EXCLUDED.trial_ai_turns`,[current.id,usage.period,trial?1:0]);
   const pro = current.plan==='pro' && isProActive(current,now);
   return {allowed:true,cheap:pro && usage.aiTurns>=PRO_AI_TURNS,notify:pro && usage.aiTurns===PRO_AI_TURNS};
  });
 }
 async consumeCapture(user: User, now = new Date()): Promise<boolean> {
  return this.withUser(user.id, async(current,manager)=> {
   const usage = await this.summary(current,now);
   if(!isProActive(current,now) && usage.captures>=FREE_CAPTURES) return false;
   await manager.query(`INSERT INTO usage_counters(user_id,period,captures) VALUES($1,$2,1)
    ON CONFLICT(user_id,period) DO UPDATE SET captures=usage_counters.captures+1`,[current.id,usage.period]);
   return true;
  });
 }
}
