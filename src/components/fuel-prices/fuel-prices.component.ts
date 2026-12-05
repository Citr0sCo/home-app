import { Component, Input, OnDestroy, OnInit, signal, WritableSignal } from '@angular/core';
import { Subject, takeUntil } from 'rxjs';
import { LocationService } from '../../services/location-service/location.service';
import { IFuelPrice } from '../../services/fuel-price-service/types/fuel-price.type';
import { FuelPriceService } from '../../services/fuel-price-service/fuel-price.service';
import { ILocationData } from '../../services/location-service/types/location-data.type';
import { UserError } from '../../core/map-network-error';

@Component({
    selector: 'fuel-prices',
    templateUrl: './fuel-prices.component.html',
    styleUrls: ['./fuel-prices.component.scss'],
    standalone: false
})
export class FuelPricesComponent implements OnInit, OnDestroy {

    @Input()
    public refreshCache: Subject<boolean> = new Subject<boolean>();

    @Input()
    public showResults: boolean = false;

    public locationRange: string = '5';
    public fuelStations: WritableSignal<Array<IFuelPrice>> = signal<Array<IFuelPrice>>([]);
    public locationData: WritableSignal<ILocationData | null> = signal<ILocationData | null>(null);
    public isLoading: WritableSignal<boolean> = signal<boolean>(false);
    public errorMessage: WritableSignal<string | null> = signal<string | null>(null);
    public hasSearched: WritableSignal<boolean> = signal<boolean>(false);

    private readonly _locationService: LocationService;
    private readonly _fuelPriceService: FuelPriceService;
    private readonly _destroy: Subject<void> = new Subject();

    constructor(locationService: LocationService, fuelPriceService: FuelPriceService) {
        this._locationService = locationService;
        this._fuelPriceService = fuelPriceService;
    }

    public ngOnInit() {
        this._locationService.getLocation()
            .pipe(takeUntil(this._destroy))
            .subscribe((response) => {
                this.locationData.set(response);
                this.triggerFuelStationLookup();
            });

        this.refreshCache
            .pipe(takeUntil(this._destroy))
            .subscribe((shouldRefresh) => {
                if (shouldRefresh) {
                    this.refreshFuelPrices();
                }
            });
    }

    public triggerFuelStationLookup(): void {
        this.isLoading.set(true);
        this.errorMessage.set(null);

        this._fuelPriceService.getAroundLocation(this.locationData()!, this.locationRange, true)
            .pipe(takeUntil(this._destroy))
            .subscribe({
                next: (fuelStations) => {
                    this.isLoading.set(false);
                    this.hasSearched.set(true);
                    this.showResults = true;
                    this.fuelStations.set(fuelStations);
                },
                error: (error: unknown) => this.handleLookupError(error)
            });
    }

    public handleMapClick(fuelStation: IFuelPrice): void {
        // Match on the station id rather than building a CSS selector from the name:
        // names can contain spaces, apostrophes and other characters that aren't valid in a selector.
        const element = Array.from(document.querySelectorAll<HTMLElement>('[data-station-id]'))
            .find((candidate) => candidate.getAttribute('data-station-id') === `${fuelStation.identifier}`);

        if (!element) {
            return;
        }

        element.classList.add('highlight-station');

        setTimeout(() => {
            element.classList.remove('highlight-station');
        }, 10000);
    }

    public refreshFuelPrices(): void {
        this.isLoading.set(true);
        this.errorMessage.set(null);

        this._locationService.getCurrentLocation(true)
            .pipe(takeUntil(this._destroy))
            .subscribe(() => {
                this._fuelPriceService.refreshCache(this.locationData()!, this.locationRange)
                    .pipe(takeUntil(this._destroy))
                    .subscribe({
                        next: (fuelStations) => {
                            this.isLoading.set(false);
                            this.hasSearched.set(true);
                            this.fuelStations.set(fuelStations);
                        },
                        error: (error: unknown) => this.handleLookupError(error)
                    });
            });
    }

    public ngOnDestroy() {
        this._destroy.next();
    }

    private handleLookupError(error: unknown): void {
        console.error('Failed to load fuel prices', error);
        this.isLoading.set(false);
        this.fuelStations.set([]);
        this.errorMessage.set(error instanceof UserError
            ? error.message
            : 'Unable to load fuel prices. Please try again later.');
    }
}
