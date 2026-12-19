import { ChangeDetectorRef, Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { IFuelPrice } from '../../services/fuel-price-service/types/fuel-price.type';
import { ConfigsService } from '../../services/configs-service/configs.service';
import { from, map, switchMap } from 'rxjs';
import { loadMapbox } from '../../core/load-mapbox';

@Component({
    selector: 'custom-map',
    templateUrl: './custom-map.component.html',
    styleUrls: ['./custom-map.component.scss'],
    standalone: false
})
export class CustomMapComponent implements OnInit {

    @Input()
    public apiKey: string | null = null;

    @Input()
    public latitude: number | null = null;

    @Input()
    public longitude: number | null = null;

    @Input()
    public fuelStations: Array<IFuelPrice> = [];

    @Output()
    public clicked: EventEmitter<IFuelPrice> = new EventEmitter<IFuelPrice>();

    private readonly _configsService: ConfigsService;
    private readonly _cdr: ChangeDetectorRef;

    constructor(configsService: ConfigsService, cdr: ChangeDetectorRef) {
        this._configsService = configsService;
        this._cdr = cdr;
    }

    public ngOnInit(): void {

        this._configsService.getAllConfigs()
            .pipe(switchMap((configs) => from(loadMapbox()).pipe(
                map((mapboxgl) => ({ configs, mapboxgl }))
            )))
            .subscribe(({ configs, mapboxgl }) => {
                mapboxgl.accessToken = configs.mapsApiKey;

                const mapInstance = new mapboxgl.Map({
                    container: 'map',
                    style: 'mapbox://styles/mapbox/streets-v12',
                    center: [this.longitude, this.latitude],
                    zoom: 11
                });

                const userLocation = new mapboxgl.Marker({ color: 'red' })
                    .setLngLat([this.longitude, this.latitude])
                    .addTo(mapInstance);

                userLocation.getElement().addEventListener('click', () => {
                    alert('Your location');
                });

                for (const fuelStation of this.fuelStations) {
                    const fuelStationLocation = new mapboxgl.Marker({ color: fuelStation.colour })
                        .setLngLat([fuelStation.longitude, fuelStation.latitude])
                        .addTo(mapInstance);

                    fuelStationLocation.getElement().addEventListener('click', () => {
                        this.handlePinClick(fuelStation);
                    });
                }

                this._cdr.detectChanges();
            });
    }

    public handlePinClick(fuelPrice: IFuelPrice): void {
        this.clicked.emit(fuelPrice);
    }
}
