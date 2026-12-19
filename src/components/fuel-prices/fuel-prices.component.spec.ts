import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { TimeagoModule } from 'ngx-timeago';
import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { of, throwError } from 'rxjs';
import { FuelPricesComponent } from './fuel-prices.component';
import { LocationService } from '../../services/location-service/location.service';
import { FuelPriceService } from '../../services/fuel-price-service/fuel-price.service';
import { ErrorCodes, UserError } from '../../core/map-network-error';
import { IFuelPrice } from '../../services/fuel-price-service/types/fuel-price.type';

describe('FuelPricesComponent', () => {
    const location = { latitude: 53.0033, longitude: -2.1827, timestamp: new Date() };

    let fixture: ComponentFixture<FuelPricesComponent>;
    let component: FuelPricesComponent;
    let fuelPriceService: { getAroundLocation: ReturnType<typeof vi.fn>; refreshCache: ReturnType<typeof vi.fn> };

    beforeEach(async () => {
        fuelPriceService = {
            getAroundLocation: vi.fn(),
            refreshCache: vi.fn()
        };

        await TestBed.configureTestingModule({
            declarations: [FuelPricesComponent],
            imports: [FormsModule, TimeagoModule.forRoot()],
            providers: [
                { provide: LocationService, useValue: { getLocation: () => of(location), getCurrentLocation: () => of(location) } },
                { provide: FuelPriceService, useValue: fuelPriceService }
            ],
            schemas: [CUSTOM_ELEMENTS_SCHEMA]
        }).compileComponents();
    });

    function createComponent(): void {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        fixture = TestBed.createComponent(FuelPricesComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    }

    it('stops loading and shows a message when the lookup fails', () => {
        fuelPriceService.getAroundLocation.mockReturnValue(throwError(() => new TypeError('boom')));

        createComponent();

        expect(component.isLoading()).toBe(false);
        expect(component.errorMessage()).toBe('Unable to load fuel prices. Please try again later.');
        expect(fixture.nativeElement.querySelector('.fuel-prices--error')?.textContent)
            .toContain('Unable to load fuel prices');
    });

    it('shows user-facing network error messages', () => {
        fuelPriceService.getAroundLocation.mockReturnValue(throwError(() => new UserError('You\'re offline', ErrorCodes.OFFLINE)));

        createComponent();

        expect(component.errorMessage()).toBe('You\'re offline');
    });

    it('clears a previous error after a successful refresh', () => {
        fuelPriceService.getAroundLocation.mockReturnValue(throwError(() => new Error('boom')));
        fuelPriceService.refreshCache.mockReturnValue(of([]));

        createComponent();
        component.refreshFuelPrices();

        expect(component.isLoading()).toBe(false);
        expect(component.errorMessage()).toBeNull();
    });

    it('says so when no stations are within range instead of rendering nothing', () => {
        fuelPriceService.getAroundLocation.mockReturnValue(of([]));

        createComponent();
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('.fuel-prices--empty')?.textContent)
            .toContain('No fuel stations found within 5km');
        expect(fixture.nativeElement.querySelector('.fuel-prices--error')).toBeNull();
    });

    it('highlights the clicked station even when its name is not a valid CSS selector', () => {
        vi.useFakeTimers();
        const station = (identifier: string, name: string): IFuelPrice => ({
            identifier, name, address: '1 Main Street', postcode: 'AB1 2CD', provider: 'gov', brand: 'Tesco',
            latitude: 53, longitude: -2, petrol_e5_price: 150, petrol_e10_price: 145, diesel_b7_price: 155,
            updatedAt: new Date().toISOString(), createdAt: new Date().toISOString(), distanceInMeters: 500,
            colour: '#00539F', logo: ''
        });
        const stations = [station('a-1', 'Sainsbury\'s Hanley'), station('b-2', '24/7 Garage #2')];
        fuelPriceService.getAroundLocation.mockReturnValue(of(stations));

        createComponent();
        document.body.appendChild(fixture.nativeElement);

        expect(() => component.handleMapClick(stations[0])).not.toThrow();

        const results = fixture.nativeElement.querySelectorAll('.fuel-prices--result');
        expect(results[0].classList).toContain('highlight-station');
        expect(results[1].classList).not.toContain('highlight-station');

        vi.advanceTimersByTime(10000);
        expect(results[0].classList).not.toContain('highlight-station');

        expect(() => component.handleMapClick(station('missing', 'Gone'))).not.toThrow();

        fixture.nativeElement.remove();
        vi.useRealTimers();
    });
});
