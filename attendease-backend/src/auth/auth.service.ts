import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '@prisma/client';
import bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service.js';
import { LoginDto } from './dto/login.dto.js';
import type {
  AuthUserProfile,
  LoginResponse,
} from './interfaces/auth-response.interface.js';

interface BasicUserRecord {
  id: number;
  idNumber: string;
  fullName: string;
  email: string;
  role: UserRole;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  private async buildUserProfile(
    user: BasicUserRecord,
  ): Promise<AuthUserProfile> {
    let sections: string[] = [];

    if (user.role === UserRole.student) {
      const enrollments = await this.prisma.enrollment.findMany({
        where: { studentId: user.id },
        select: {
          subject: {
            select: { section: true },
          },
        },
        orderBy: {
          subject: { subjectCode: 'asc' },
        },
      });

      sections = Array.from(
        new Set(enrollments.map((entry) => entry.subject.section)),
      ).sort();
    } else if (
      user.role === UserRole.faculty ||
      user.role === UserRole.adviser
    ) {
      const subjects = await this.prisma.subject.findMany({
        where: { facultyId: user.id },
        select: { section: true },
        orderBy: { subjectCode: 'asc' },
      });

      sections = Array.from(
        new Set(subjects.map((subject) => subject.section)),
      ).sort();
    }

    return {
      userId: user.id,
      idNumber: user.idNumber,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      section: sections[0] ?? null,
      sections,
      isAdviser: user.role === UserRole.adviser,
    };
  }

  async login(dto: LoginDto): Promise<LoginResponse> {
    const identifier = dto.identifier.trim();

    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: identifier, mode: 'insensitive' } },
          { idNumber: { equals: identifier, mode: 'insensitive' } },
        ],
      },
      select: {
        id: true,
        idNumber: true,
        fullName: true,
        email: true,
        passwordHash: true,
        role: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid email/ID number or password.');
    }

    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email/ID number or password.');
    }

    const accessToken = this.jwtService.sign({
      sub: user.id,
      email: user.email,
      role: user.role,
    });

    const profile = await this.buildUserProfile(user);

    return {
      accessToken,
      user: profile,
    };
  }

  async getMe(userId: number): Promise<AuthUserProfile> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        idNumber: true,
        fullName: true,
        email: true,
        role: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException(
        'Authenticated user account was not found.',
      );
    }

    return this.buildUserProfile(user);
  }
}
