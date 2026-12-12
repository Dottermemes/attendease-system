import { Module } from '@nestjs/common';
import { StudentEarlyWarningsController } from './student-early-warnings.controller.js';
import { StudentEarlyWarningsService } from './student-early-warnings.service.js';

@Module({
  controllers: [StudentEarlyWarningsController],
  providers: [StudentEarlyWarningsService]
})
export class StudentEarlyWarningsModule {}
