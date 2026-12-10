import type { OperatorId } from '../../core/types/domain';
import { aorOperator } from './operators/aor';
import { boundaryOperator } from './operators/boundary';
import { lcrOperator } from './operators/lcr';
import { rorOperator } from './operators/ror';
import { sbrOperator } from './operators/sbr';
import type { MutationOperator } from './operators/types';
import { uoiOperator } from './operators/uoi';

const OPERATOR_REGISTRY = new Map<OperatorId, MutationOperator>([
  ['AOR', aorOperator],
  ['ROR', rorOperator],
  ['LCR', lcrOperator],
  ['UOI', uoiOperator],
  ['SBR', sbrOperator],
  ['BOUNDARY', boundaryOperator]
]);

export function getRegisteredOperator(id: OperatorId): MutationOperator {
  const op = OPERATOR_REGISTRY.get(id);
  if (!op) {
    throw new Error(`Unknown mutation operator: ${id}`);
  }
  return op;
}

export function getRegisteredOperators(operatorIds?: readonly OperatorId[]): MutationOperator[] {
  if (!operatorIds) {
    return Array.from(OPERATOR_REGISTRY.values());
  }
  const uniqueIds = Array.from(new Set(operatorIds));
  return uniqueIds.map(getRegisteredOperator);
}
