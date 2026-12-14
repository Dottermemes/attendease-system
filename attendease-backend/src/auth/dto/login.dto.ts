import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class LoginDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Email or ID number must be a string.' })
  @IsNotEmpty({ message: 'Email or ID number is required.' })
  @MaxLength(100, {
    message: 'Email or ID number must not exceed 100 characters.',
  })
  identifier!: string;

  @IsString({ message: 'Password must be a string.' })
  @IsNotEmpty({ message: 'Password is required.' })
  @MaxLength(255, { message: 'Password must not exceed 255 characters.' })
  password!: string;
}
