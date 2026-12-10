import type { OperatorId, OperatorStats } from '../../core/types/domain';
import { ALL_OPERATORS } from '../../core/config/schema';

/**
 * Initial operator priority weights inspired by Petrovic et al. (IEEE TSE 2021)
 * industrial usefulness and survivability data across statement/relational/logical/arithmetic operators.
 */
export const COLD_START_WEIGHTS: Readonly<Record<OperatorId, number>> = {
  ROR: 0.88,
  LCR: 0.84,
  AOR: 0.80,
  SBR: 0.74,
  UOI: 0.66,
  BOUNDARY: 0.62
};

export function createInitialOperatorStats(): OperatorStats[] {
  return ALL_OPERATORS.map((operator) => ({
    operator,
    generated: 0,
    killed: 0,
    survived: 0,
    usefulFeedbackCount: 0,
    unproductiveCount: 0,
    weight: COLD_START_WEIGHTS[operator]
  }));
}
