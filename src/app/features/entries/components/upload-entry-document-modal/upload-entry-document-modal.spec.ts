import { ComponentFixture, TestBed } from '@angular/core/testing';

import { UploadEntryDocumentModal } from './upload-entry-document-modal';

describe('UploadEntryDocumentModal', () => {
  let component: UploadEntryDocumentModal;
  let fixture: ComponentFixture<UploadEntryDocumentModal>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UploadEntryDocumentModal],
    }).compileComponents();

    fixture = TestBed.createComponent(UploadEntryDocumentModal);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
