import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, Observable, of, switchMap } from 'rxjs';
import { IWeatherData } from './types/weather-data.type';
import { WeatherMapper } from './weather.mapper';
import { ConfigsService } from '../configs-service/configs.service';

export const WEATHER_CACHE_DURATION_MS = 1000 * 60 * 60;

@Injectable()
export class WeatherService {

    private _httpClient: HttpClient;
    private _cachedWeather: IWeatherData | null = null;
    private _configsService: ConfigsService;

    constructor(httpClient: HttpClient, configsService: ConfigsService) {
        this._httpClient = httpClient;
        this._configsService = configsService;
    }

    /**
     * Returns the cached weather while it is fresher than WEATHER_CACHE_DURATION_MS,
     * otherwise fetches live weather.
     */
    public getWeatherFor(latitude: number | null, longitude: number | null): Observable<IWeatherData | null> {

        if (this._cachedWeather === null && localStorage.getItem('cachedWeather')) {
            this._cachedWeather = JSON.parse(`${localStorage.getItem('cachedWeather')}`);
        }

        return this.getLiveWeather(latitude, longitude);
    }

    public getLiveWeather(latitude: number | null, longitude: number | null, force: boolean = false): Observable<IWeatherData | null> {

        if (this._cachedWeather !== null && !force) {
            const differenceInTime = new Date().getTime() - new Date(this._cachedWeather.timestamp).getTime();

            if (differenceInTime < WEATHER_CACHE_DURATION_MS) {
                return of(this._cachedWeather);
            }
        }

        if (latitude === 0 && longitude === 0) {
            return of(null);
        }

        return this._configsService.getAllConfigs()
            .pipe(
                switchMap((configs) => this._httpClient.get(`https://api.openweathermap.org/data/2.5/weather?lat=${latitude}&lon=${longitude}&appid=${configs.weatherApiKey}&units=metric`)),
                map((response) => {
                    const weather = WeatherMapper.map(response);
                    localStorage.setItem('cachedWeather', JSON.stringify(weather));
                    this._cachedWeather = weather;
                    return weather;
                })
            );
    }

}
