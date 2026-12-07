import { Inject, Injectable } from '@nestjs/common';
import { Result } from '../../../../core/domain/base/result';
import { UseCase } from '../../../../core/application/base/use-case.base';
import { NotificationService } from '../../../notifications/application/services/notification.service';
import { Task, TaskStatus } from '../../domain/entities/task.entity';
import type { ITaskRepository } from '../../domain/repositories/task.repository.interface';
import { TaskResponseDto } from '../dtos/task.dto';

interface TaskRelationSummary {
  id: string;
  firstName: string;
  lastName: string;
}

type TaskWithRelations = Task & {
  assignee?: TaskRelationSummary | null;
  contact?: TaskRelationSummary | null;
  deal?: { id: string; title: string } | null;
};

export interface UpdateTaskStatusRequest {
  taskId: string;
  orgId: string;
  status: TaskStatus;
  userId?: string;
}

@Injectable()
export class UpdateTaskStatusUseCase
  implements UseCase<UpdateTaskStatusRequest, TaskResponseDto>
{
  constructor(
    @Inject('ITaskRepository') private readonly taskRepo: ITaskRepository,
    private readonly notificationService: NotificationService,
  ) {}

  async execute(
    request: UpdateTaskStatusRequest,
  ): Promise<Result<TaskResponseDto>> {
    const task = await this.taskRepo.findByIdForOrganization(
      request.taskId,
      request.orgId,
    );

    if (!task || task.isDeleted || task.orgId !== request.orgId) {
      return Result.fail<TaskResponseDto>('Task not found or access denied');
    }

    task.updateStatus(request.status);
    await this.taskRepo.save(task);

    // Fetch the task with relations, retaining the organization boundary.
    const savedTask = await this.taskRepo.findByIdForOrganization(
      task.id,
      request.orgId,
    );
    if (!savedTask || savedTask.isDeleted) {
      return Result.fail<TaskResponseDto>('Failed to retrieve updated task');
    }

    const taskWithRelations = savedTask as TaskWithRelations;

    // Notify creator if task is completed by someone else.
    if (
      request.status === 'DONE' &&
      taskWithRelations.creatorId !== taskWithRelations.assigneeId &&
      taskWithRelations.creatorId !== request.userId
    ) {
      await this.notificationService.notify({
        recipientId: taskWithRelations.creatorId,
        type: 'TASK_COMPLETED',
        title: 'Task Completed',
        body: `Task "${taskWithRelations.title}" has been marked as completed.`,
        metadata: { taskId: taskWithRelations.id },
      });
    }

    const assignee = taskWithRelations.assignee;
    const contact = taskWithRelations.contact;
    const deal = taskWithRelations.deal;

    return Result.ok<TaskResponseDto>({
      id: taskWithRelations.id,
      title: taskWithRelations.title,
      status: taskWithRelations.status,
      priority: taskWithRelations.priority,
      assigneeId: taskWithRelations.assigneeId,
      contactId: taskWithRelations.contactId,
      dealId: taskWithRelations.dealId,
      dueDate: taskWithRelations.dueDate,
      assignee: assignee
        ? {
            id: assignee.id,
            firstName: assignee.firstName,
            lastName: assignee.lastName,
            fullName: `${assignee.firstName} ${assignee.lastName}`,
          }
        : undefined,
      contact: contact
        ? {
            id: contact.id,
            firstName: contact.firstName,
            lastName: contact.lastName,
            fullName: `${contact.firstName} ${contact.lastName}`,
          }
        : undefined,
      deal: deal
        ? {
            id: deal.id,
            title: deal.title,
          }
        : undefined,
      createdAt: taskWithRelations.createdAt!,
    });
  }
}
