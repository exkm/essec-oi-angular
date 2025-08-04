import { Component, Input, OnInit } from '@angular/core';
import { EuiLoadingService, EuiSidesheetService } from '@elemental-ui/core';
import { OverlayRef } from '@angular/cdk/overlay';
import { TranslateService } from '@ngx-translate/core';
import { PageEvent } from '@angular/material/paginator';

import {PasswordItemData, PolicyValidationResult} from 'imx-api-qer';
import { MetadataService } from 'qbm';
import { CheckPasswordsComponent } from '.././check-passwords.component';
import { PasswordHelper } from '.././password-helper';
import { PasswordService } from '.././password.service';
import { PasswordItem } from '.././password-item';
import { Column, GetLocalDataForPage, IColumn } from '.././helpers.model';
import {AbstractControl, AsyncValidatorFn, UntypedFormControl, UntypedFormGroup, ValidatorFn} from "@angular/forms";
import {Subscription} from "rxjs";
import {Router} from "@angular/router";
import { ConfirmationService, SnackBarService, AuthenticationService } from 'qbm';

@Component({
  selector: 'imx-dashboard-pw-essec',
  templateUrl: './dashboard-pw-essec.component.html',
  styleUrls: ['./dashboard-pw-essec.component.scss']
})
export class DashboardPwEssecComponent implements OnInit {
  public isOnlyOneCentralAccount: boolean = false;
  public myPasswordVisibility: boolean;
  public showHelper = true;
  public passwordItems: PasswordItem[];
  public passwordHelper = new PasswordHelper();
  public columnDefs: { [id: string]: Column } = {};
  public dataCollection: { totalCount: number; Data: PasswordItem[] };

  public readonly dataColumns = ['display', 'tabledisplay'];
  public readonly paginatorConfig = {
    index: 0,
    size: 5,
    sizeOptions: [5, 10, 20, 50, 100, 200, 500],
    showFirstLastButtons: false,
    hidden: false,
  };

  private stateCached: { page: number; pageSize: number; skip: number };

  /** Identifier of the identity to set a password for. If this is not set, the logged-in user will be used. */
  @Input() set uidPerson(val: string) {
    this.passwordHelper.uidPerson = val;
  }

  public get embedded(): boolean {
    return this.passwordHelper.embedded;
  }
  @Input() public set embedded(val: boolean) {
    this.passwordHelper.embedded = val;
  }

  public get passwordRepeatControl(): AbstractControl {
    return this.passwordForm.get('passwordRepeat');
  }

  public get passwordControl(): AbstractControl {
    return this.passwordForm.get('password');
  }

  public passwordHide = true;
  public passwordRepeatHide = true;

  public passwordForm = new UntypedFormGroup({
    password: new UntypedFormControl('',
      {
        asyncValidators: DashboardPwEssecComponent.validateOnServer(this.passwordSvc, this.passwordHelper),
        updateOn: 'blur'
      }),
    passwordRepeat: new UntypedFormControl('',
      {
        updateOn: 'blur'
      }),
  }, {
    validators: DashboardPwEssecComponent.sameValue(),
    updateOn: 'blur'
  });


  private closeClickSubscription: Subscription;

  private characters: string = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+{}[]:;\'<>,.?/|\\-~`';


  constructor(
    private readonly sideSheet: EuiSidesheetService,
    private readonly busy: EuiLoadingService,
    private readonly metadataSvc: MetadataService,
    private passwordSvc: PasswordService,
    private translate: TranslateService,
    private readonly confirmation: ConfirmationService,
    private readonly snackBar: SnackBarService,
    private router: Router,
    private authentication: AuthenticationService) {
    this.addColumnDef({
      id: 'display',
      title: '#LDS#User account',
      getValue: (row: PasswordItem) => row.display,
    });

    this.addColumnDef({
      id: 'tabledisplay',
      title: '#LDS#Type',
      getValue: (row: PasswordItem) => row.tableDisplay,
    });

    this.addColumnDef({
      id: 'lastset',
      title: '#LDS#Last changed on',
      getValue: (row: PasswordItem) => row.dataItem.PasswordLastSet,
    });

    this.addColumnDef({
      id: 'actions',
      title: '#LDS#Type',
      getValue: (row: PasswordItem) => row.dataItem,
    });
  }

  public getDateDisplay(row: PasswordItem): string {
    const pls = row.dataItem.PasswordLastSet;
    if (!pls) {
      return '';
    }
    const date = pls instanceof Date ? pls : new Date(pls);
    return date.toLocaleDateString(this.translate.currentLang);
  }

  public async ngOnInit(): Promise<void> {
    let overlayRef: OverlayRef;
    setTimeout(() => (overlayRef = this.busy.show()));
    try {
      this.passwordHelper.passwordItemData = await this.passwordSvc.getPasswordItems(this.passwordHelper.uidPerson);

      if (this.passwordHelper.passwordItemData.Items && this.passwordHelper.passwordItemData.Items.length > 0) {
        this.passwordHelper.passwordItemData.Items = this.passwordHelper.passwordItemData.Items.filter(x => x.IsCentralPassword);
      }

      this.passwordItems = this.passwordHelper.passwordItemData.Items.map((elem) => new PasswordItem(elem));
    } finally {
      setTimeout(() => this.busy.hide(overlayRef));
    }

    await this.metadataSvc.updateNonExisting(this.passwordItems.map((elem) => elem.tableName));
    for (const p of this.passwordItems) {
      p.tableDisplay = this.metadataSvc.tables[p.tableName].DisplaySingular;
    }

    this.updateDataCollection();

    if (this.authentication.shouldSetNewRandomPassword) {
      this.authentication.shouldSetNewRandomPassword = false;
      await this.savePassword(this.generatePassword())
    }
  }

  public async enterPassword(item: PasswordItemData): Promise<void> {
    this.passwordHelper.selectItem(item);
    this.sideSheet.open(CheckPasswordsComponent, {
      title: await this.translate.get('#LDS#Heading Set New Password').toPromise(),
      padding: '0px',
      width: '50%',
      icon: 'password',
      disableClose: true,
      testId: 'set-new-password-sidesheet',
      data: this.passwordHelper,
    });
  }

  public handlePage(e: PageEvent): void {
    this.updateDataCollection({
      skip: e.pageIndex * e.pageSize,
      page: e.pageIndex,
      pageSize: e.pageSize,
    });
  }

  public onHelperDismissed(): void {
    this.showHelper = false;
  }

  private addColumnDef(def: IColumn): void {
    const column = new Column();
    column.id = def.id;
    column.title = def.title;
    column.getValue = def.getValue;
    this.columnDefs[def.id] = column;
  }

  private updateDataCollection(state?: { page: number; pageSize: number; skip: number }): void {
    if (state) {
      this.stateCached = state;
    }
    if (!this.stateCached) {
      this.stateCached = {
        skip: this.paginatorConfig.index * this.paginatorConfig.size,
        page: this.paginatorConfig.index,
        pageSize: this.paginatorConfig.size,
      };
    }

    this.dataCollection = {
      totalCount: this.passwordItems.length,
      Data: GetLocalDataForPage(this.passwordItems, this.stateCached),
    };

    this.isOnlyOneCentralAccount = this.dataCollection.Data && this.dataCollection.Data.length === 1;
    if (this.isOnlyOneCentralAccount) {
      this.passwordHelper.selectItem(this.dataCollection.Data[0].dataItem);
    }

  }

  public async savePassword(newPassword?: string): Promise<void> {
    let overlayRef: OverlayRef;
    setTimeout(() => overlayRef = this.busy.show());

    let results: PolicyValidationResult[];
    try {
      results = await this.passwordSvc.postOrCheckPassword({
        NewPassword: newPassword ? newPassword : this.passwordControl.value,
        CheckOnly: false,
        Ids: [this.passwordHelper.selectedPassword.Id]
      }, this.passwordHelper.uidPerson);
    } finally {
      setTimeout(() => this.busy.hide(overlayRef));
    }

    if (results.length === 0) {
      if (!newPassword) {
        this.snackBar.open({ key: '#LDS#Your password has been successfully changed.' });
      }
      if (!this.passwordHelper.embedded)
        this.router.navigate(['']);
    } else {
      this.passwordControl.setErrors({ checkResult: results });
    }
  }

  public isSamePassword(): boolean {
    const passwordValue = this.passwordForm.get('password').value;
    const passwordRepeatValue = this.passwordForm.get('passwordRepeat').value;

    return passwordValue === passwordRepeatValue;
  }

  private static validateOnServer(svc: PasswordService, helper: PasswordHelper): AsyncValidatorFn {
    return async (control: UntypedFormControl): Promise<{ [key: string]: PolicyValidationResult[] } | null> => {
      const value = control.value;

      if (value == null || !helper.selectedPassword) {
        return null;
      }

      let check: PolicyValidationResult[];

      helper.isValidating = true;
      try {
        check = await svc.postOrCheckPassword({
          NewPassword: value,
          CheckOnly: true,
          Ids: [helper.selectedPassword.Id]
        }, helper.uidPerson);
      } finally {
        helper.isValidating = false;
      }

      return check != null && check.length === 0 ? null : { checkResult: check };
    };

  }

  private static sameValue(): ValidatorFn {
    return (control: UntypedFormGroup): { [key: string]: boolean } | null => {

      const passwordValue = control.get('password').value;
      const passwordRepeatValue = control.get('passwordRepeat').value;

      if (passwordValue !== '' && passwordRepeatValue === '') {
        return null;
      }
      return passwordValue === passwordRepeatValue ? null : { notSameValue: true };
    };
  }

  generatePassword(length: number = 12): string {
    let result = '';
    const charactersLength = this.characters.length;
    for (let i = 0; i < length; i++) {
      result += this.characters.charAt(Math.floor(Math.random() * charactersLength));
    }
    return result;
  }

}
