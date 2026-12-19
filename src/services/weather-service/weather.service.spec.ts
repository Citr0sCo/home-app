import { HttpClient } from '@angular/common/http';
import { of } from 'rxjs';
import { ConfigsService } from '../configs-service/configs.service';
import { IConfigs } from '../configs-service/types/configs.type';
import { IWeatherData } from './types/weather-data.type';
import { WEATHER_CACHE_DURATION_MS, WeatherService } from './weather.service';

describe('WeatherService', () => {
    const apiResponse = {
        name: 'Stoke',
        weather: [{ main: 'Clouds', description: 'broken clouds' }],
        coord: { lat: 53, lon: -2 },
        main: { feels_like: 9, humidity: 80, pressure: 1010, temp: 10, temp_max: 11, temp_min: 9 },
        wind: { deg: 180, gust: 5, speed: 3 }
    };

    let httpClient: { get: ReturnType<typeof vi.fn> };
    let configsService: { getAllConfigs: ReturnType<typeof vi.fn> };
    let service: WeatherService;

    function cacheWeatherAged(ageMs: number): void {
        const cached = { name: 'Cached', timestamp: new Date(Date.now() - ageMs) } as IWeatherData;
        localStorage.setItem('cachedWeather', JSON.stringify(cached));
    }

    beforeEach(() => {
        localStorage.clear();
        httpClient = { get: vi.fn().mockReturnValue(of(apiResponse)) };
        configsService = { getAllConfigs: vi.fn().mockReturnValue(of({ weatherApiKey: 'test-key' } as IConfigs)) };
        service = new WeatherService(httpClient as unknown as HttpClient, configsService as unknown as ConfigsService);
    });

    afterEach(() => localStorage.clear());

    it('returns stored weather without calling the API while it is under an hour old', () => {
        cacheWeatherAged(WEATHER_CACHE_DURATION_MS - 60_000);
        let result: IWeatherData | null = null;

        service.getWeatherFor(53, -2).subscribe((weather) => result = weather);

        expect(httpClient.get).not.toHaveBeenCalled();
        expect(result!.name).toBe('Cached');
    });

    it('fetches live weather when the stored weather is over an hour old', () => {
        cacheWeatherAged(WEATHER_CACHE_DURATION_MS + 60_000);
        let result: IWeatherData | null = null;

        service.getWeatherFor(53, -2).subscribe((weather) => result = weather);

        expect(httpClient.get).toHaveBeenCalledTimes(1);
        expect(result!.name).toBe('Stoke');
        expect(JSON.parse(localStorage.getItem('cachedWeather')!).name).toBe('Stoke');
    });

    it('waits for configs so the request carries the API key', () => {
        service.getWeatherFor(53, -2).subscribe();

        expect(httpClient.get).toHaveBeenCalledWith(expect.stringContaining('appid=test-key'));
    });
});
