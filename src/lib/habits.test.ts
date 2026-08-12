import { describe, expect, it } from 'vitest';
import { calculateStreak, dateKey } from './habits';
describe('calculateStreak',()=>{
 it('counts consecutive local calendar days',()=>{ expect(calculateStreak(['2026-08-10','2026-08-11','2026-08-12'],new Date(2026,7,12))).toBe(3) });
 it('allows today to be pending',()=>{ expect(calculateStreak(['2026-08-10','2026-08-11'],new Date(2026,7,12))).toBe(2) });
 it('handles a year boundary',()=>{ expect(calculateStreak(['2025-12-31','2026-01-01'],new Date(2026,0,1))).toBe(2) });
 it('uses local date keys',()=>{ expect(dateKey(new Date(2024,1,29))).toBe('2024-02-29') });
});
