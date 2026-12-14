import { FORECASTS_ROUTES } from './forecasts.routes';
import { ForecastsPageComponent } from './forecasts-page.component';

describe('forecast routes', () => {
  it('exposes a dedicated read-only projection page', () => {
    expect(FORECASTS_ROUTES).toHaveSize(1);
    expect(FORECASTS_ROUTES[0].path).toBe('');
    expect(FORECASTS_ROUTES[0].component).toBe(ForecastsPageComponent);
  });
});
