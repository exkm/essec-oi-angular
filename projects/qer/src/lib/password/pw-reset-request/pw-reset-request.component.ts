import {Component, ComponentFactoryResolver, OnDestroy, OnInit, ViewChild} from '@angular/core';
import { ExtDirective, AuthConfigProvider, ISessionState, AppConfigService, AuthenticationService, ClassloggerService, SystemInfoService, UserMessageService } from 'qbm';
import {Globals} from 'imx-qbm-dbts';
import {ActivatedRoute, Router} from '@angular/router';
import {EuiLoadingService, EuiSplashScreenService, EuiTheme, EuiThemeService} from '@elemental-ui/core';
import {HighContrastModeDetector} from '@angular/cdk/a11y';
import {PersonService} from '../../person/person.service';
import {PasswordService} from "../password.service";

@Component({
  selector: 'imx-pw-reset-request',
  templateUrl: './pw-reset-request.component.html',
  styleUrls: ['./pw-reset-request.component.scss']
})
export class PwResetRequestComponent implements OnInit {
  @ViewChild(ExtDirective, { static: true }) public directive: ExtDirective;

  public readonly product: { name: string; copyright: string } = {
    name: Globals.QIM_ProductNameFull,
    copyright: Globals.QBM_Copyright,
  };
  public selectedConfigProvider: AuthConfigProvider;
  public sessionState: ISessionState;
  public logoUrl: string;
  public newUserConfigProvider: AuthConfigProvider;
  public username = '';

  constructor(
    public readonly appConfigService: AppConfigService,
    private readonly authentication: AuthenticationService,
    private readonly router: Router,
    private readonly logger: ClassloggerService,
    private readonly systemInfoService: SystemInfoService,
    private readonly componentFactoryResolver: ComponentFactoryResolver,
    private readonly splash: EuiSplashScreenService,
    private readonly busyService: EuiLoadingService,
    private readonly themeService: EuiThemeService,
    private readonly detector: HighContrastModeDetector,
    private readonly route: ActivatedRoute,
    private readonly personService: PersonService,
    private readonly passwordService: PasswordService,
    private readonly messageService: UserMessageService,
  ) {
  }

  public async ngOnInit(): Promise<void> {
    const config = await this.systemInfoService.getImxConfig();
    if (config.DefaultHtmlTheme) {
      if (config.DefaultHtmlTheme === 'eui-auto-theme' && this.detector.getHighContrastMode() > 0) {
        this.themeService.setTheme(EuiTheme.CONTRAST);
      } else {
        this.themeService.setTheme(<EuiTheme>config.DefaultHtmlTheme);
      }
    }
    if (config.CompanyLogoUrl) {
      // make relative URL absolute if needed
      this.logoUrl = new URL(config.CompanyLogoUrl, this.appConfigService.BaseUrl).href;
    }
    this.product.name = 'ESSEC Business School';

    this.initCustomAuthFlowView(this.selectedConfigProvider);
    this.splash.close();
  }

  public async resetPassword(): Promise<void> {
    await this.passwordService.getHelloworld(this.username);
    return;
    const res = await this.personService.getAll({
      PageSize: 20,
      StartIndex: 0,
      filter: [
        {
          Type: 2,
          Expression: {
            Expressions: [
              {
                PropertyId: 'CentralAccount',
                Operator: '=',
                LogOperator: 0,
                Value: this.username
              }
            ],
            LogOperator: 0
          }
        }
      ],
      withProperties: '-UID_Locality',
    }, undefined);
    if (res && res.Data && res.Data.length > 0) {
      if (res.Data[0].GetEntity().GetKeys().length > 0) {
        await this.passwordService.sendPwReset(res.Data[0].GetEntity().GetKeys());
      }
    } else {
      this.messageService.subject.next({
        type: 'error',
        text: 'Der angegebene Benutzername ist nicht vorhanden.',
      });
    }
    // Prevent the content from being cleared incase the sidesheet is closed unsuccessfully
    this.initCustomAuthFlowView(this.newUserConfigProvider, false);
  }

  private initCustomAuthFlowView(configProvider: AuthConfigProvider, shouldClear: boolean = true): void {
    if (this.directive) {
      if (shouldClear) {
        this.directive.viewContainerRef.clear();
      }
      if (configProvider?.customAuthFlow) {
        this.directive.viewContainerRef.createComponent(
          this.componentFactoryResolver.resolveComponentFactory(configProvider.customAuthFlow.getEntryComponent())
        );
      }
    }
  }

}
