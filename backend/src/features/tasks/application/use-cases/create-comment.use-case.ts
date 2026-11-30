import { Inject, Injectable } from '@nestjs/common';
import { UseCase } from '../../../../core/application/base/use-case.base';
import { Result } from '../../../../core/domain/base/result';
import type { ITaskCommentRepository } from '../../domain/repositories/task-comment.repository.interface';
import { TaskComment } from '../../domain/entities/task-comment.entity';
import type { ITaskRepository } from '../../domain/repositories/task.repository.interface';
import { CreateCommentDto, CommentResponseDto } from '../dtos/comment.dto';
import { NotificationService } from '../../../notifications/application/services/notification.service';

export interface CreateTaskCommentRequest {
  taskId: string;
  orgId: string;
  authorId: string;
  content: string;
}

@Injectable()
export class CreateTaskCommentUseCase
  implements UseCase<CreateTaskCommentRequest, CommentResponseDto>
{
  constructor(
    @Inject('ITaskCommentRepository')
    private readonly commentRepo: ITaskCommentRepository,
    @Inject('ITaskRepository')
    private readonly taskRepo: ITaskRepository,
    private readonly notificationService: NotificationService,
  ) {}

  async execute(
    request: CreateTaskCommentRequest,
  ): Promise<Result<CommentResponseDto>> {
    const task = await this.taskRepo.findByIdForOrganization(
      request.taskId,
      request.orgId,
    );

    if (!task || task.isDeleted) {
      return Result.fail<CommentResponseDto>(
        'Task not found or access denied',
      );
    }

    const commentOrError = TaskComment.create({
      taskId: request.taskId,
      authorId: request.authorId,
      content: request.content,
    });

    if (commentOrError.isFailure) {
      return Result.fail<CommentResponseDto>(commentOrError.error!);
    }

    const comment = commentOrError.getValue();
    await this.commentRepo.save(comment);

    const authorId = String(request.authorId);
    const assigneeId = task.assigneeId ? String(task.assigneeId) : null;
    const creatorId = task.creatorId ? String(task.creatorId) : null;

    if (assigneeId && assigneeId !== authorId) {
      await this.notificationService.notify({
        recipientId: assigneeId,
        type: 'COMMENT_ADDED' as any,
        title: 'New Comment on Task',
        body: `A new comment was added to "${task.title}"`,
        metadata: { taskId: task.id, commentId: comment.id },
      });
    }

    if (
      creatorId &&
      creatorId !== authorId &&
      creatorId !== assigneeId
    ) {
      await this.notificationService.notify({
        recipientId: creatorId,
        type: 'COMMENT_ADDED' as any,
        title: 'New Comment on Task',
        body: `A new comment was added to a task you created "${task.title}"`,
        metadata: { taskId: task.id, commentId: comment.id },
      });
    }

    return Result.ok<CommentResponseDto>({
      id: comment.id,
      taskId: comment.taskId,
      authorId: comment.authorId,
      authorName: 'You',
      content: comment.content,
      createdAt: comment.createdAt,
    });
  }
}
