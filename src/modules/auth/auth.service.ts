import {
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcrypt';
import { createHash, randomUUID, timingSafeEqual } from 'crypto';
import type { SignOptions } from 'jsonwebtoken';
import { Model } from 'mongoose';
import {
  LoginAttempt,
  LoginAttemptDocument,
} from './entities/login-attempt.entity';
import { UserDocument } from '../users/entities/user.entity';
import { UsersService } from '../users/users.service';
import { ChangePasswordDto, LoginDto } from './dtos/auth.dto';
import { UpdateProfileDto } from './dtos/update-profile.dto';
import type {
  AccessTokenPayload,
  RefreshTokenPayload,
} from './interfaces/auth-user.interface';

const MAX_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const LOCK_MS = 15 * 60 * 1000;
const MAX_SESSIONS = 5;
const REFRESH_GRACE_MS = 10 * 1000;
const INVALID_MESSAGE = 'Email atau kata sandi salah.';
const RATE_MESSAGE =
  'Terlalu banyak percobaan masuk. Coba lagi beberapa saat lagi.';

type RefreshResult = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: Awaited<ReturnType<UsersService['getAuthUser']>>;
};

@Injectable()
export class AuthService {
  private readonly accessSecret: string;
  private readonly refreshSecret: string;
  private readonly accessTtl: string;
  private readonly refreshTtl: string;
  private readonly inflightRefreshes = new Map<
    string,
    { tokenHash: string; promise: Promise<RefreshResult> }
  >();
  private readonly recentRefreshes = new Map<
    string,
    { tokenHash: string; result: RefreshResult; expiresAt: number }
  >();

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    @InjectModel(LoginAttempt.name)
    private readonly attemptModel: Model<LoginAttemptDocument>,
  ) {
    this.accessSecret = this.configService.getOrThrow('JWT_ACCESS_SECRET');
    this.refreshSecret = this.configService.getOrThrow('JWT_REFRESH_SECRET');
    this.accessTtl = this.configService.get('JWT_ACCESS_TTL', '15m');
    this.refreshTtl = this.configService.get('JWT_REFRESH_TTL', '7d');
  }

  async login(dto: LoginDto, ip: string) {
    const identifier = (dto.identifier || dto.email || dto.phone || '').trim();
    if (!identifier) throw this.invalidCredentials();

    const key = `${ip}|${identifier.toLowerCase()}`;
    await this.assertNotRateLimited(key);

    const user = await this.usersService.findForAuth(identifier);
    if (!user) {
      await this.bumpAttempt(key);
      throw this.invalidCredentials();
    }

    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      throw this.locked(user.lockedUntil);
    }
    if (user.lockedUntil) {
      user.lockedUntil = null;
      user.failedLoginCount = 0;
    }

    const passwordOk =
      user.isActive && (await bcrypt.compare(dto.password, user.passwordHash));
    if (!passwordOk) {
      await this.bumpAttempt(key);
      user.failedLoginCount += 1;
      if (user.failedLoginCount >= MAX_ATTEMPTS) {
        user.lockedUntil = new Date(Date.now() + LOCK_MS);
        await user.save();
        throw this.locked(user.lockedUntil);
      }
      await user.save();
      throw this.invalidCredentials();
    }

    await this.attemptModel.deleteOne({ key });
    user.failedLoginCount = 0;
    user.lockedUntil = null;
    user.lastLoginAt = new Date();

    const tokens = await this.issueTokens(user);
    return { ...tokens, user: await this.usersService.getAuthUser(user.id) };
  }

  async refresh(rawToken: string | undefined): Promise<RefreshResult> {
    if (!rawToken) throw this.invalidSession();

    let payload: RefreshTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<RefreshTokenPayload>(
        rawToken,
        {
          secret: this.refreshSecret,
        },
      );
    } catch {
      throw this.invalidSession();
    }
    if (payload.type !== 'refresh' || !payload.jti) throw this.invalidSession();

    const now = Date.now();
    const recent = this.recentRefreshes.get(payload.jti);
    if (recent && recent.expiresAt > now && this.hashMatches(rawToken, recent.tokenHash)) {
      return recent.result;
    }

    const inflight = this.inflightRefreshes.get(payload.jti);
    if (inflight && this.hashMatches(rawToken, inflight.tokenHash)) {
      return inflight.promise;
    }

    const tokenHash = this.hashToken(rawToken);
    const promise = this.performRefresh(payload, rawToken).then((result) => {
      this.pruneRecentRefreshes(Date.now());
      this.recentRefreshes.set(payload.jti, {
        tokenHash,
        result,
        expiresAt: Date.now() + REFRESH_GRACE_MS,
      });
      return result;
    });

    this.inflightRefreshes.set(payload.jti, { tokenHash, promise });
    try {
      return await promise;
    } finally {
      const current = this.inflightRefreshes.get(payload.jti);
      if (current?.promise === promise) {
        this.inflightRefreshes.delete(payload.jti);
      }
    }
  }

  private async performRefresh(
    payload: RefreshTokenPayload,
    rawToken: string,
  ): Promise<RefreshResult> {
    const user = await this.usersService.findByIdWithRefreshTokens(payload.sub);
    if (!user || !user.isActive) throw this.invalidSession();

    const stored = user.refreshTokens.find(
      (token) => token.jti === payload.jti,
    );
    const matches =
      stored &&
      stored.expiresAt.getTime() > Date.now() &&
      this.hashMatches(rawToken, stored.hash);

    if (!matches) {
      // Token tidak dikenal/kedaluwarsa → cabut semua sesi (deteksi reuse).
      user.refreshTokens = [];
      await user.save();
      throw this.invalidSession();
    }

    user.refreshTokens = user.refreshTokens.filter(
      (token) => token.jti !== payload.jti,
    );
    const tokens = await this.issueTokens(user);
    return { ...tokens, user: await this.usersService.getAuthUser(user.id) };
  }

  private pruneRecentRefreshes(now: number) {
    if (this.recentRefreshes.size < 100) return;
    for (const [key, entry] of this.recentRefreshes.entries()) {
      if (entry.expiresAt <= now) {
        this.recentRefreshes.delete(key);
      }
    }
  }

  async logout(rawToken: string | undefined) {
    if (!rawToken) return { message: 'Sesi diakhiri.' };

    try {
      const payload = await this.jwtService.verifyAsync<RefreshTokenPayload>(
        rawToken,
        {
          secret: this.refreshSecret,
        },
      );
      if (payload.jti) {
        this.recentRefreshes.delete(payload.jti);
      }
      const user = await this.usersService.findByIdWithRefreshTokens(
        payload.sub,
      );
      if (user) {
        user.refreshTokens = user.refreshTokens.filter(
          (token) => token.jti !== payload.jti,
        );
        await user.save();
      }
    } catch {
      // Token sudah tidak valid — cookie tetap dihapus oleh controller.
    }

    return { message: 'Sesi diakhiri.' };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.usersService.findByIdWithPassword(userId);
    if (!user || !(await bcrypt.compare(dto.oldPassword, user.passwordHash))) {
      throw new HttpException(
        {
          statusCode: HttpStatus.BAD_REQUEST,
          code: 'INVALID_OLD_PASSWORD',
          message: 'Kata sandi lama tidak sesuai.',
        },
        HttpStatus.BAD_REQUEST,
      );
    }

    user.passwordHash = await bcrypt.hash(dto.newPassword, 12);
    user.mustChangePassword = false;
    user.refreshTokens = [];
    await user.save();

    return { message: 'Kata sandi berhasil diubah. Silakan masuk kembali.' };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    return this.usersService.updateProfile(userId, dto);
  }

  async updateAvatar(userId: string, filename: string) {
    return this.usersService.updateAvatar(userId, filename);
  }

  cookieOptions() {
    return {
      httpOnly: true,
      secure: this.configService.get('COOKIE_SECURE') === 'true',
      sameSite: 'lax' as const,
      path: '/',
      maxAge: this.parseDurationMs(this.refreshTtl),
    };
  }

  private async issueTokens(user: UserDocument) {
    const jti = randomUUID();
    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(
        {
          sub: user.id,
          email: user.email,
          type: 'access',
        } satisfies AccessTokenPayload,
        {
          secret: this.accessSecret,
          expiresIn: this.accessTtl as SignOptions['expiresIn'],
        },
      ),
      this.jwtService.signAsync(
        { sub: user.id, jti, type: 'refresh' } satisfies RefreshTokenPayload,
        {
          secret: this.refreshSecret,
          expiresIn: this.refreshTtl as SignOptions['expiresIn'],
        },
      ),
    ]);

    user.refreshTokens = [
      ...user.refreshTokens.slice(-(MAX_SESSIONS - 1)),
      {
        jti,
        hash: this.hashToken(refreshToken),
        expiresAt: new Date(Date.now() + this.parseDurationMs(this.refreshTtl)),
      },
    ];
    await user.save();

    return {
      accessToken,
      refreshToken,
      expiresIn: Math.floor(this.parseDurationMs(this.accessTtl) / 1000),
    };
  }

  private async assertNotRateLimited(key: string) {
    const attempt = await this.attemptModel.findOne({ key });
    if (
      attempt &&
      attempt.count >= MAX_ATTEMPTS &&
      attempt.expiresAt.getTime() > Date.now()
    ) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          code: 'RATE_LIMITED',
          message: RATE_MESSAGE,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private async bumpAttempt(key: string) {
    const now = new Date();
    const attempt = await this.attemptModel.findOne({ key });
    const expiresAt = new Date(now.getTime() + ATTEMPT_WINDOW_MS);

    if (!attempt || attempt.expiresAt.getTime() <= now.getTime()) {
      await this.attemptModel.updateOne(
        { key },
        { $set: { count: 1, expiresAt } },
        { upsert: true },
      );
      return;
    }

    await this.attemptModel.updateOne(
      { key },
      { $inc: { count: 1 }, $set: { expiresAt } },
    );
  }

  private invalidCredentials() {
    return new UnauthorizedException({
      statusCode: HttpStatus.UNAUTHORIZED,
      code: 'INVALID_CREDENTIALS',
      message: INVALID_MESSAGE,
    });
  }

  private invalidSession() {
    return new UnauthorizedException({
      statusCode: HttpStatus.UNAUTHORIZED,
      code: 'INVALID_SESSION',
      message: 'Sesi telah berakhir. Silakan masuk kembali.',
    });
  }

  private locked(until: Date) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((until.getTime() - Date.now()) / 1000),
    );
    return new HttpException(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        code: 'ACCOUNT_LOCKED',
        message: `Akun terkunci sementara. Coba lagi ${Math.ceil(retryAfterSec / 60)} menit lagi.`,
        retryAfterSec,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  private hashToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  private hashMatches(token: string, hash: string) {
    const actual = Buffer.from(this.hashToken(token));
    const expected = Buffer.from(hash);
    return (
      actual.length === expected.length && timingSafeEqual(actual, expected)
    );
  }

  private parseDurationMs(value: string) {
    const match = /^(\d+)([smhd])$/.exec(value);
    if (!match) return 7 * 24 * 60 * 60 * 1000;
    const amount = Number(match[1]);
    const unit =
      { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[match[2]] ?? 1000;
    return amount * unit;
  }
}
