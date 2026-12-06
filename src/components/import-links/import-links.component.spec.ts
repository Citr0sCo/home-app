import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { LinkService } from '../../services/link-service/link.service';
import { ImportLinksComponent } from './import-links.component';

describe('ImportLinksComponent', () => {
    let fixture: ComponentFixture<ImportLinksComponent>;
    let imports: Subject<unknown>;

    beforeEach(async () => {
        imports = new Subject<unknown>();

        await TestBed.configureTestingModule({
            declarations: [ImportLinksComponent],
            providers: [
                { provide: LinkService, useValue: { importLinks: () => imports, importColumns: () => imports } }
            ]
        }).compileComponents();

        fixture = TestBed.createComponent(ImportLinksComponent);
        fixture.detectChanges();
    });

    afterEach(() => {
        fixture.destroy();
        TestBed.resetTestingModule();
    });

    function parse(content: string): void {
        fixture.componentInstance.handleFileParse({ target: { result: content } });
    }

    it('shows the success message once the import finishes', () => {
        parse(JSON.stringify([{ host: 'example.local' }]));
        imports.next([]);
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('.alert-success')?.textContent).toContain('Successfully imported links!');
    });

    it('shows the error message when the import fails', () => {
        parse(JSON.stringify([{ name: 'Column' }]));
        imports.error(new Error('nope'));
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('.alert-danger')?.textContent).toContain('Failed to import columns!');
    });
});
