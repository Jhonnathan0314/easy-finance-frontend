import { periodQueryParams } from './period-query';

describe('periodQueryParams', () => {
  it('sends nothing in calendar mode or without a query', () => {
    expect(periodQueryParams(null)).toEqual({});
    expect(periodQueryParams({})).toEqual({});
    expect(periodQueryParams({ periodType: 'CALENDAR_MONTH', cycleStartDay: 15 })).toEqual({});
  });

  it('sends cycleStartDay only for the retrospective mode', () => {
    expect(periodQueryParams({ periodType: 'FINANCIAL_CYCLE', cycleStartDay: 15 })).toEqual({
      periodType: 'FINANCIAL_CYCLE',
      cycleStartDay: undefined
    });
    expect(periodQueryParams({ periodType: 'RETROSPECTIVE_CYCLE', cycleStartDay: 15 })).toEqual({
      periodType: 'RETROSPECTIVE_CYCLE',
      cycleStartDay: 15
    });
  });
});
