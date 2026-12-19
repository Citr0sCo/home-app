import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { of, throwError } from 'rxjs';
import { WeatherComponent } from './weather.component';
import { LocationService } from '../../services/location-service/location.service';
import { WeatherService } from '../../services/weather-service/weather.service';
import { IWeatherData } from '../../services/weather-service/types/weather-data.type';

describe('WeatherComponent', () => {
    const location = { latitude: 53.0033, longitude: -2.1827, timestamp: new Date() };
    const weather = (name: string) => ({
        name,
        weatherShortDescription: 'Clouds',
        weatherDescription: 'broken clouds',
        temperature: 10,
        timestamp: new Date()
    } as IWeatherData);

    let fixture: ComponentFixture<WeatherComponent>;
    let component: WeatherComponent;
    let weatherService: { getWeatherFor: ReturnType<typeof vi.fn>; getLiveWeather: ReturnType<typeof vi.fn> };

    beforeEach(async () => {
        vi.useFakeTimers();
        weatherService = { getWeatherFor: vi.fn(), getLiveWeather: vi.fn() };

        await TestBed.configureTestingModule({
            declarations: [WeatherComponent],
            providers: [
                { provide: LocationService, useValue: { getLocation: () => of(location), getCurrentLocation: () => of(location) } },
                { provide: WeatherService, useValue: weatherService }
            ],
            schemas: [CUSTOM_ELEMENTS_SCHEMA]
        }).compileComponents();
    });

    afterEach(() => {
        fixture?.destroy();
        vi.useRealTimers();
    });

    function createComponent(): void {
        fixture = TestBed.createComponent(WeatherComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
        // The first weather check is scheduled with timer(0), i.e. on the next tick.
        vi.advanceTimersByTime(0);
    }

    it('re-checks the weather periodically without user interaction', () => {
        weatherService.getWeatherFor
            .mockReturnValueOnce(of(weather('First')))
            .mockReturnValueOnce(of(weather('Second')));

        createComponent();
        expect(component.weather()!.name).toBe('First');

        vi.advanceTimersByTime(WeatherComponent.REFRESH_CHECK_INTERVAL_MS);

        expect(weatherService.getWeatherFor).toHaveBeenCalledTimes(2);
        expect(component.weather()!.name).toBe('Second');
    });

    it('keeps the last weather and keeps polling after a failed check', () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        weatherService.getWeatherFor
            .mockReturnValueOnce(of(weather('First')))
            .mockReturnValueOnce(throwError(() => new Error('boom')))
            .mockReturnValueOnce(of(weather('Third')));

        createComponent();
        vi.advanceTimersByTime(WeatherComponent.REFRESH_CHECK_INTERVAL_MS);
        expect(component.weather()!.name).toBe('First');

        vi.advanceTimersByTime(WeatherComponent.REFRESH_CHECK_INTERVAL_MS);
        expect(component.weather()!.name).toBe('Third');
    });

    it('stops the spinner when a manual refresh fails', () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        weatherService.getWeatherFor.mockReturnValue(of(weather('First')));
        weatherService.getLiveWeather.mockReturnValue(throwError(() => new Error('boom')));

        createComponent();
        component.refreshWeather();

        expect(component.isCheckingWeather()).toBe(false);
        expect(component.weather()!.name).toBe('First');
    });
});
