import { Module } from '@nestjs/common';
import { StudentActionCenterController } from './student-action-center.controller.js';
import { StudentActionCenterService } from './student-action-center.service.js';

@Module({
  controllers: [StudentActionCenterController],
  providers: [StudentActionCenterService],
})
export class StudentActionCenterModule {}
