import { Inject, Injectable } from '@nestjs/common';
import { Result } from '../../../../core/domain/base/result';
import { UseCase } from '../../../../core/application/base/use-case.base';
import { NotificationService } from '../../../notifications/application/services/notification.service';
import { TaskStatus } from '../../domain/entities/task.entity';
import type { ITaskRepository } from '../../domain/repositories/task.repository.interface';
import { TaskResponseDto } from '../dtos/task.dto';

export interface UpdateTaskStatusRequest {
  taskId: string;
  orgId: string;
  status: TaskStatus;
  userId?: string;
}

@Injectable()
export class UpdateTaskStatusUseCase implements UseCase<UpdateTaskStatusRequest, TaskResponseDto> {
  constructor(
    @Inject('ITaskRepository') private readonly taskRepo: ITaskRepository,
    private readonly notificationService: NotificationService,
  ) {}

  async execute(request: UpdateTaskStatusRequest): Promise<Result<TaskResponseDto>> {
    const task = await this.taskRepo.findByIdForOrganization(request.taskId, request.orgId);

    if (!task || task.isDeleted) {
      return Result.fail<TaskResponseDto>('Task not found or access denied');
    }

    if (task.orgId !== request.orgId) {
      return Result.fail<TaskResponseDto>('Task not found or access denied');
    }

    task.updateStatus(request.status);

    await this.taskRepo.save(task);

    // Fetch the task with relations, retaining the organization boundary.
    const savedTask = await this.taskRepo.findByIdForOrganization(task.id, request.orgId);
    if (!savedTask || savedTask.isDeleted) {
      return Result.fail<TaskResponseDto>('Failed to retrieve updated task');
    }

    // Notify creator if task is completed by someone else.
    if (
      request.status === 'DONE' &&
      savedTask.creatorId !== savedTask.assigneeId &&
      savedTask.creatorId !== request.userId
    ) {
      await this.notificationService.notify({
        recipientId: savedTask.creatorId,
        type: 'TASK_COMPLETED',
        title: 'Task Completed',
        body: `Task "${savedTask.title}" has been marked as completed.`,
        metadata: { taskId: savedTask.id },
      });
    }

    return Result.ok<TaskResponseDto>({
      id: savedTask.id,
      title: savedTask.title,
      status: savedTask.status,
      priority: savedTask.priority,
      assigneeId: savedTask.assigneeId,
      contactId: savedTask.contactId,
      dealId: savedTask.dealId,
      dueDate: savedTask.dueDate,
      assignee: (savedTask as any).assignee
        ? {
            id: (savedTask as any).assignee.id,
            firstName: (savedTask as any).assignee.firstName,
            lastName: (savedTask as any).assignee.lastName,
            fullName: `${(savedTask as any).assignee.firstName} ${(savedTask as any).assignee.lastName}`,
          }
        : undefined,
      contact: (savedTask as any).contact
        ? {
            id: (savedTask as any).contact.id,
            firstName: (savedTask as any).contact.firstName,
            lastName: (savedTask as any).contact.lastName,
            fullName: `${(savedTask as any).contact.firstName} ${(savedTask as any).contact.lastName}`,
          }
        : undefined,
      deal: (savedTask as any).deal
        ? {
            id: (savedTask as any).deal.id,
            title: (savedTask as any).deal.title,
          }
        : undefined,
      createdAt: savedTask.createdAt!,
    });
  }
}
