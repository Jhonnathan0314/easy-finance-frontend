import { Pipe, PipeTransform } from '@angular/core';

import { Maybe, MoneyOptions, formatDate, formatDateTime, formatMoney, formatPercent, formatQuantity, formatText } from './format';

/** `{{ importe | money }}` — COP, sin ocultar centavos. `| money:2` fuerza dos decimales. */
@Pipe({ name: 'money', standalone: true })
export class MoneyPipe implements PipeTransform {
  transform(value: Maybe<number>, fractionDigits: MoneyOptions['fractionDigits'] = 'auto'): string {
    return formatMoney(value, { fractionDigits });
  }
}

/** `{{ fecha | dateEs }}` — fecha de calendario dd/MM/aaaa sin corrimientos por zona horaria. */
@Pipe({ name: 'dateEs', standalone: true })
export class DateEsPipe implements PipeTransform {
  transform(value: Maybe<string>): string {
    return formatDate(value);
  }
}

/** `{{ instante | dateTimeEs }}` — hora de Colombia, dd/MM/aaaa HH:mm. */
@Pipe({ name: 'dateTimeEs', standalone: true })
export class DateTimeEsPipe implements PipeTransform {
  transform(value: Maybe<string | Date>): string {
    return formatDateTime(value);
  }
}

/** `{{ valor | percentEs }}` (puntos porcentuales) o `| percentEs:'fraction'`. */
@Pipe({ name: 'percentEs', standalone: true })
export class PercentEsPipe implements PipeTransform {
  transform(value: Maybe<number>, base: 'points' | 'fraction' = 'points'): string {
    return formatPercent(value, { base });
  }
}

@Pipe({ name: 'quantity', standalone: true })
export class QuantityPipe implements PipeTransform {
  transform(value: Maybe<number>, maxDecimals = 0): string {
    return formatQuantity(value, maxDecimals);
  }
}

@Pipe({ name: 'textOrUnknown', standalone: true })
export class TextOrUnknownPipe implements PipeTransform {
  transform(value: Maybe<string>): string {
    return formatText(value);
  }
}
