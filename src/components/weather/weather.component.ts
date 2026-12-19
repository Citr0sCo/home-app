import { Component, Input, OnDestroy, OnInit, signal, WritableSignal } from '@angular/core';
import { catchError, EMPTY, finalize, Observable, Subject, switchMap, takeUntil, timer } from 'rxjs';
import { WeatherService } from '../../services/weather-service/weather.service';
import { IWeatherData } from '../../services/weather-service/types/weather-data.type';
import { LocationService } from '../../services/location-service/location.service';

@Component({
    selector: 'weather',
    templateUrl: './weather.component.html',
    styleUrls: ['./weather.component.scss'],
    standalone: false
})
export class WeatherComponent implements OnInit, OnDestroy {

    /**
     * How often to check whether the cached weather has expired. The API itself is only
     * called once the cache is older than WEATHER_CACHE_DURATION_MS (one hour); checking
     * more often than that means a refresh happens shortly after expiry, not up to an
     * hour late.
     */
    public static readonly REFRESH_CHECK_INTERVAL_MS: number = 1000 * 60 * 5;

    @Input()
    public refreshCache: Subject<boolean> = new Subject<boolean>();

    public isCheckingWeather: WritableSignal<boolean> = signal<boolean>(false);
    public weather: WritableSignal<IWeatherData | null> = signal<IWeatherData | null>(null);

    public currentTime: Date = new Date();

    private readonly _locationService: LocationService;
    private readonly _weatherService: WeatherService;
    private readonly _destroy: Subject<void> = new Subject();

    constructor(locationService: LocationService, weatherService: WeatherService) {
        this._locationService = locationService;
        this._weatherService = weatherService;
    }

    public ngOnInit() {
        timer(0, WeatherComponent.REFRESH_CHECK_INTERVAL_MS)
            .pipe(
                switchMap(() => this._locationService.getLocation()),
                switchMap((location) => this.handleWeatherErrors(
                    this._weatherService.getWeatherFor(location.latitude, location.longitude)
                )),
                takeUntil(this._destroy)
            )
            .subscribe((response) => {
                this.weather.set(response);
            });

        this.refreshCache
            .pipe(takeUntil(this._destroy))
            .subscribe((shouldRefresh) => {
                if (shouldRefresh) {
                    this.refreshWeather();
                }
            });
    }

    public getWeatherIcon(weatherDescription: string): string {

        if (weatherDescription.toUpperCase() === 'CLOUDS') {
            return 'fa fa-cloud';
        }

        if (weatherDescription.toUpperCase() === 'RAIN') {
            return 'fa fa-tint';
        }

        if (weatherDescription.toUpperCase() === 'CLEAR') {
            return 'fas fa-sun';
        }

        if (weatherDescription.toUpperCase() === 'SNOW') {
            return 'far fa-snowflake';
        }

        if (this.currentTime.getHours() < 6 && this.currentTime.getHours() > 18) {
            return 'fa fa-moon-o';
        }

        return 'fas fa-sun';
    }

    public roundWeatherTemperature(temperature: number): string {
        return `${Math.round(temperature * 100) / 100}℃`;
    }

    public titleCase(input: string): string {
        const splitStr = input.toLowerCase().split(' ');
        for (let i = 0; i < splitStr.length; i++) {
            splitStr[i] = splitStr[i].charAt(0).toUpperCase() + splitStr[i].substring(1);
        }
        return splitStr.join(' ');
    }

    public refreshWeather(): void {
        this.isCheckingWeather.set(true);

        this._locationService.getCurrentLocation()
            .pipe(
                switchMap((location) => this.handleWeatherErrors(
                    this._weatherService.getLiveWeather(location.latitude, location.longitude)
                )),
                takeUntil(this._destroy),
                finalize(() => this.isCheckingWeather.set(false))
            )
            .subscribe((response) => this.weather.set(response));
    }

    public ngOnDestroy() {
        this._destroy.next();
    }

    private handleWeatherErrors(weather: Observable<IWeatherData | null>): Observable<IWeatherData | null> {
        return weather.pipe(
            catchError((error) => {
                // Keep showing the last known weather; the next check will retry.
                console.error('Unable to load weather', error);
                return EMPTY;
            })
        );
    }
}
