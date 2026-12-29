import { Scalar, type CustomScalar } from '@nestjs/graphql';
import { GraphQLError, Kind, type ValueNode } from 'graphql';
import { validMinorAmount } from './room-type.validation.js';

export abstract class MinorUnitAmount {}

function parseAmount(value: unknown): number {
  if (!validMinorAmount(value)) {
    throw new GraphQLError(
      'Price must be a positive safe integer in minor units',
    );
  }
  return value;
}

@Scalar('MinorUnitAmount', () => MinorUnitAmount)
export class MinorUnitAmountScalar implements CustomScalar<unknown, number> {
  description =
    'A positive safe integer denominated in the currency’s minor units.';

  serialize(value: unknown): number {
    return parseAmount(value);
  }

  parseValue(value: unknown): number {
    return parseAmount(value);
  }

  parseLiteral(node: ValueNode): number {
    return parseAmount(node.kind === Kind.INT ? Number(node.value) : undefined);
  }
}
