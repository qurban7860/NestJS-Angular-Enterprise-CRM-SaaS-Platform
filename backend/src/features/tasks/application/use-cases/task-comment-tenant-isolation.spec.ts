import type { NotificationService } from '../../../notifications/application/services/notification.service';
import type { ITaskCommentRepository } from '../../domain/repositories/task-comment.repository.interface';
import type { ITaskRepository } from '../../domain/repositories/task.repository.interface';
import type { Task } from '../../domain/entities/task.entity';
import { CreateTaskCommentUseCase } from './create-comment.use-case';
import { ListTaskCommentsUseCase } from './list-comments.use-case';

describe('task comment tenant isolation', () => {
  const taskId = 'task-from-org-b';
  const callerOrgId = 'org-a';

  it('does not list comments when the task belongs to another organization', async () => {
    const findByIdForOrganization = jest.fn().mockResolvedValue(null);
    const findByTaskId = jest.fn();
    const taskRepo = {
      findByIdForOrganization,
    } as unknown as ITaskRepository;
    const commentRepo = {
      findByTaskId,
    } as unknown as ITaskCommentRepository;

    const result = await new ListTaskCommentsUseCase(
      commentRepo,
      taskRepo,
    ).execute({
      taskId,
      orgId: callerOrgId,
    });

    expect(findByIdForOrganization).toHaveBeenCalledWith(taskId, callerOrgId);
    expect(result.isFailure).toBe(true);
    expect(result.error).toBe('Task not found or access denied');
    expect(findByTaskId).not.toHaveBeenCalled();
  });

  it('does not create a comment when the task belongs to another organization', async () => {
    const findByIdForOrganization = jest.fn().mockResolvedValue(null);
    const save = jest.fn();
    const notify = jest.fn();
    const taskRepo = {
      findByIdForOrganization,
    } as unknown as ITaskRepository;
    const commentRepo = {
      save,
    } as unknown as ITaskCommentRepository;
    const notificationService = { notify } as unknown as NotificationService;

    const result = await new CreateTaskCommentUseCase(
      commentRepo,
      taskRepo,
      notificationService,
    ).execute({
      taskId,
      orgId: callerOrgId,
      authorId: 'user-from-org-a',
      content: 'Unauthorized comment attempt',
    });

    expect(findByIdForOrganization).toHaveBeenCalledWith(taskId, callerOrgId);
    expect(result.isFailure).toBe(true);
    expect(result.error).toBe('Task not found or access denied');
    expect(save).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it('does not list comments for a soft-deleted task', async () => {
    const findByIdForOrganization = jest
      .fn()
      .mockResolvedValue({ isDeleted: true });
    const findByTaskId = jest.fn();
    const taskRepo = {
      findByIdForOrganization,
    } as unknown as ITaskRepository;
    const commentRepo = {
      findByTaskId,
    } as unknown as ITaskCommentRepository;

    const result = await new ListTaskCommentsUseCase(
      commentRepo,
      taskRepo,
    ).execute({
      taskId,
      orgId: callerOrgId,
    });

    expect(result.isFailure).toBe(true);
    expect(findByTaskId).not.toHaveBeenCalled();
  });

  it('does not create comments for a soft-deleted task', async () => {
    const findByIdForOrganization = jest
      .fn()
      .mockResolvedValue({ isDeleted: true });
    const save = jest.fn();
    const notify = jest.fn();
    const taskRepo = {
      findByIdForOrganization,
    } as unknown as ITaskRepository;
    const commentRepo = {
      save,
    } as unknown as ITaskCommentRepository;
    const notificationService = { notify } as unknown as NotificationService;

    const result = await new CreateTaskCommentUseCase(
      commentRepo,
      taskRepo,
      notificationService,
    ).execute({
      taskId,
      orgId: callerOrgId,
      authorId: 'user-from-org-a',
      content: 'Comment on deleted task',
    });

    expect(result.isFailure).toBe(true);
    expect(save).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it('allows comment listing for a non-deleted task in the caller organization', async () => {
    const task = { isDeleted: false } as Task;
    const findByIdForOrganization = jest.fn().mockResolvedValue(task);
    const findByTaskId = jest.fn().mockResolvedValue([]);
    const taskRepo = {
      findByIdForOrganization,
    } as unknown as ITaskRepository;
    const commentRepo = {
      findByTaskId,
    } as unknown as ITaskCommentRepository;

    const result = await new ListTaskCommentsUseCase(
      commentRepo,
      taskRepo,
    ).execute({
      taskId: 'task-from-org-a',
      orgId: callerOrgId,
    });

    expect(result.isSuccess).toBe(true);
    expect(findByTaskId).toHaveBeenCalledWith('task-from-org-a');
  });
});
