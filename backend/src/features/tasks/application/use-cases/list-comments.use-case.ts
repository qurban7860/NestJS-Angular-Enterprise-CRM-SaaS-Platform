import { Inject, Injectable } from '@nestjs/common';
import { UseCase } from '../../../../core/application/base/use-case.base';
import { Result } from '../../../../core/domain/base/result';
import type { TaskComment } from '../../domain/entities/task-comment.entity';
import type { ITaskCommentRepository } from '../../domain/repositories/task-comment.repository.interface';
import type { ITaskRepository } from '../../domain/repositories/task.repository.interface';
import { CommentResponseDto } from '../dtos/comment.dto';

export interface ListTaskCommentsRequest {
  taskId: string;
  orgId: string;
}

@Injectable()
export class ListTaskCommentsUseCase
  implements UseCase<ListTaskCommentsRequest, CommentResponseDto[]>
{
  constructor(
    @Inject('ITaskCommentRepository')
    private readonly commentRepo: ITaskCommentRepository,
    @Inject('ITaskRepository')
    private readonly taskRepo: ITaskRepository,
  ) {}

  async execute(
    request: ListTaskCommentsRequest,
  ): Promise<Result<CommentResponseDto[]>> {
    const task = await this.taskRepo.findByIdForOrganization(
      request.taskId,
      request.orgId,
    );

    if (!task || task.isDeleted) {
      return Result.fail<CommentResponseDto[]>(
        'Task not found or access denied',
      );
    }

    const comments = await this.commentRepo.findByTaskId(request.taskId);

    return Result.ok<CommentResponseDto[]>(
      comments.map((comment) => {
        const author = (
          comment as TaskComment & {
            author?: { firstName: string; lastName: string };
          }
        ).author;

        return {
          id: comment.id,
          taskId: comment.taskId,
          authorId: comment.authorId,
          authorName: author
            ? `${author.firstName} ${author.lastName}`
            : 'Unknown User',
          content: comment.content,
          createdAt: comment.createdAt,
        };
      }),
    );
  }
}
