import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SendEntryEmailModal } from './send-entry-email-modal';

describe('SendEntryEmailModal', () => {
  let component: SendEntryEmailModal;
  let fixture: ComponentFixture<SendEntryEmailModal>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SendEntryEmailModal],
    }).compileComponents();

    fixture = TestBed.createComponent(SendEntryEmailModal);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
