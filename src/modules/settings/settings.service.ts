import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AppSetting, AppSettingDocument } from './entities/app-setting.entity';
import { UpdateBrandingDto } from './dtos/branding.dto';

const BRANDING_KEY = 'branding';
const MAX_BANNER_BYTES = 7 * 1024 * 1024;

@Injectable()
export class SettingsService {
  constructor(
    @InjectModel(AppSetting.name)
    private readonly settingModel: Model<AppSettingDocument>,
  ) {}

  async getBranding() {
    const setting = await this.getOrCreate();
    return this.sanitize(setting);
  }

  async updateBranding(dto: UpdateBrandingDto, userId: string) {
    if (dto.loginBannerDataUrl) {
      const base64 = dto.loginBannerDataUrl.split(',')[1] ?? '';
      if (Buffer.from(base64, 'base64').length > MAX_BANNER_BYTES) {
        throw new BadRequestException('Ukuran banner maksimal 5 MB.');
      }
    }

    const setting = await this.getOrCreate();
    if (dto.loginBackground !== undefined)
      setting.loginBackground = dto.loginBackground;
    if (dto.accent !== undefined) setting.accent = dto.accent;
    if (dto.footerText !== undefined) setting.footerText = dto.footerText;
    if (dto.loginBannerDataUrl !== undefined) {
      setting.loginBannerDataUrl = dto.loginBannerDataUrl;
      setting.loginBannerName = dto.loginBannerDataUrl
        ? (dto.loginBannerName ?? null)
        : null;
    }
    setting.updatedBy = Types.ObjectId.isValid(userId)
      ? new Types.ObjectId(userId)
      : null;
    await setting.save();

    return this.sanitize(setting);
  }

  private getOrCreate() {
    return this.settingModel.findOneAndUpdate(
      { key: BRANDING_KEY },
      { $setOnInsert: { key: BRANDING_KEY } },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
    );
  }

  private sanitize(setting: AppSettingDocument) {
    return {
      loginBannerDataUrl: setting.loginBannerDataUrl,
      loginBannerName: setting.loginBannerName,
      loginBackground: setting.loginBackground,
      accent: setting.accent,
      footer: setting.footerText,
    };
  }
}
