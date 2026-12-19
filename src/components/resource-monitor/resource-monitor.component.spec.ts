import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ResourceMonitorComponent } from './resource-monitor.component';
import { IStatModel } from '../../services/stats-service/types/stat-model.type';

describe('ResourceMonitorComponent', () => {
  let component: ResourceMonitorComponent;
  let fixture: ComponentFixture<ResourceMonitorComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ResourceMonitorComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(ResourceMonitorComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should hide the monitor when stats are empty or undefined', () => {
    expect(component.stats()).toBeNull();

    fixture.componentRef.setInput('allStats', undefined);
    fixture.detectChanges();

    expect(component.stats()).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Memory');
  });

  it('should aggregate all container stats and render after the signal changes', () => {
    const containerStats: Array<IStatModel> = [
      {
        name: 'home-app_app.1.1kc5vnra432ohzygalny7e1x7',
        cpuUsage: { percentage: 1.59, total: 0, used: 0 },
        memoryUsage: { percentage: 1.37, total: 16761109872.64, used: 229533286.4 },
        diskUsage: { percentage: 46, total: 65334538240, used: 29921378304 }
      },
      {
        name: 'sparkyfitness_sparkyfitness-db.1.s4ok58s1nkl1lqs7x5ocd7wxc',
        cpuUsage: { percentage: 0, total: 0, used: 0 },
        memoryUsage: { percentage: 0.43, total: 16761109872.64, used: 72225914.88 },
        diskUsage: { percentage: 46, total: 65334538240, used: 29921378304 }
      }
    ];

    fixture.componentRef.setInput('allStats', containerStats);
    fixture.detectChanges();

    const stats = component.stats();
    expect(stats).not.toBeNull();
    expect(stats!.name).toBe('server');
    expect(stats!.cpuUsage.percentage).toBe(1.59);
    expect(stats!.memoryUsage.used).toBe(301759201.28);
    expect(stats!.memoryUsage.total).toBe(16761109872.64);
    expect(stats!.memoryUsage.percentage).toBeCloseTo(1.8006, 3);
    expect(stats!.diskUsage.used).toBe(29921378304);
    expect(stats!.diskUsage.total).toBe(65334538240);
    expect(stats!.diskUsage.percentage).toBeCloseTo(45.797, 3);
    expect(fixture.nativeElement.textContent).toContain('Memory');
    expect(fixture.nativeElement.textContent).toContain('Disk');
  });

  it('should cap aggregate CPU usage at 100 percent', () => {
    fixture.componentRef.setInput('allStats', [
      { cpuUsage: { percentage: 75 } } as IStatModel,
      { cpuUsage: { percentage: 50 } } as IStatModel
    ]);
    fixture.detectChanges();

    expect(component.stats()?.cpuUsage.percentage).toBe(100);
  });

  it('should show a single row of bars per node with hover labels', () => {
    fixture.componentRef.setInput('allStats', [
      {
        name: 'container',
        cpuUsage: { percentage: 50, total: 8, used: 4 },
        memoryUsage: { percentage: 50, total: 32e9, used: 16e9 },
        diskUsage: { percentage: 25, total: 100e9, used: 25e9 }
      }
    ]);
    fixture.componentRef.setInput('nodes', [
      {
        name: 'docker-swarm-01',
        cpuUsage: { percentage: 12.5, total: 4, used: 0.5 },
        memoryUsage: { percentage: 25, total: 16e9, used: 4e9 }
      },
      {
        name: 'docker-swarm-02',
        cpuUsage: { percentage: 150, total: 4, used: 6 },
        memoryUsage: { percentage: 50, total: 16e9, used: 8e9 }
      }
    ]);
    fixture.detectChanges();

    const sections = fixture.nativeElement.querySelectorAll('.col-md-4');
    const cpuBars = sections[0].querySelectorAll('.resource-bars__bar');
    const memoryBars = sections[1].querySelectorAll('.resource-bars__bar');

    expect(cpuBars.length).toBe(2);
    expect(memoryBars.length).toBe(2);
    expect(cpuBars[0].getAttribute('title')).toBe('docker-swarm-01: CPU 12.5%');
    expect(cpuBars[1].getAttribute('title')).toBe('docker-swarm-02: CPU 100%');
    expect(cpuBars[0].querySelector('.custom-progress-bar__fill').style.width).toBe('12.5%');
    expect(cpuBars[1].querySelector('.custom-progress-bar__fill').style.width).toBe('100%');
    expect(memoryBars[0].getAttribute('title')).toContain('docker-swarm-01');
    expect(memoryBars[0].getAttribute('title')).toContain('Memory');
    expect(memoryBars[0].getAttribute('title')).toContain('25%');
    expect(memoryBars[0].querySelector('.custom-progress-bar__fill').style.width).toBe('25%');
  });

  it('should keep one aggregate bar when no node stats are provided', () => {
    fixture.componentRef.setInput('allStats', [
      {
        name: 'container',
        cpuUsage: { percentage: 50, total: 8, used: 4 },
        memoryUsage: { percentage: 50, total: 32e9, used: 16e9 },
        diskUsage: { percentage: 25, total: 100e9, used: 25e9 }
      }
    ]);
    fixture.detectChanges();

    const sections = fixture.nativeElement.querySelectorAll('.col-md-4');
    expect(sections[0].querySelectorAll('.resource-bars__bar').length).toBe(1);
    expect(sections[1].querySelectorAll('.resource-bars__bar').length).toBe(1);
  });

  it('should use zero-safe defaults for incomplete container stats', () => {
    const incompleteStats = [{
      name: 'container-with-missing-values',
      cpuUsage: {},
      memoryUsage: {},
      diskUsage: {}
    }] as Array<IStatModel>;

    fixture.componentRef.setInput('allStats', incompleteStats);
    fixture.detectChanges();

    expect(component.stats()).toEqual({
      cpuUsage: { percentage: 0, total: 0, used: 0 },
      memoryUsage: { percentage: 0, total: 0, used: 0 },
      diskUsage: { percentage: 0, total: 0, used: 0 },
      name: 'server'
    });
  });
});