import { Task } from '../../domain/entities/task.entity';
import { ITaskRepository } from '../../domain/repositories/task.repository.interface';
import { NotificationService } from '../../../notifications/application/services/notification.service';
import { UpdateTaskStatusUseCase } from './update-task-status.use-case';

describe('UpdateTaskStatusUseCase', () => {
  const organizationId = 'org-a';
  const taskId = 'task-1';

  let taskRepo: jest.Mocked<ITaskRepository>;
  let notify: jest.Mock;
  let useCase: UpdateTaskStatusUseCase;

  const createTask = (overrides: { orgId?: string; isDeleted?: boolean } = {}) =>
    Task.create(
      {
        title: 'Prepare proposal',
        status: 'TODO',
        priority: 'MEDIUM',
        orgId: overrides.orgId ?? organizationId,
        creatorId: 'user-1',
        tags: [],
        isDeleted: overrides.isDeleted ?? false,
        version: 0,
      },
      taskId,
    ).getValue();

  beforeEach(() => {
    taskRepo = {
      findById: jest.fn(),
      findByIdForOrganization: jest.fn(),
      findByOrgId: jest.fn(),
      save: jest.fn(),
      findByAssigneeId: jest.fn(),
      findByContactId: jest.fn(),
      findByDealId: jest.fn(),
      delete: jest.fn(),
    };
    notify = jest.fn();
    useCase = new UpdateTaskStatusUseCase(
      taskRepo,
      { notify } as unknown as NotificationService,
    );
  });

  it('uses organization-scoped lookups before and after updating a task', async () => {
    const task = createTask();
    taskRepo.findByIdForOrganization.mockResolvedValue(task);
    taskRepo.save.mockResolvedValue(undefined);

    const result = await useCase.execute({
      taskId,
      orgId: organizationId,
      status: 'IN_PROGRESS',
      userId: 'user-2',
    });

    expect(result.isSuccess).toBe(true);
    expect(result.getValue().status).toBe('IN_PROGRESS');
    expect(taskRepo.findByIdForOrganization).toHaveBeenNthCalledWith(
      1,
      taskId,
      organizationId,
    );
    expect(taskRepo.findByIdForOrganization).toHaveBeenNthCalledWith(
      2,
      taskId,
      organizationId,
    );
    expect(taskRepo.findById).not.toHaveBeenCalled();
    expect(taskRepo.save).toHaveBeenCalledWith(task);
  });

  it('does not update a task when the organization-scoped lookup finds no record', async () => {
    taskRepo.findByIdForOrganization.mockResolvedValue(null);

    const result = await useCase.execute({
      taskId,
      orgId: organizationId,
      status: 'DONE',
    });

    expect(result.isFailure).toBe(true);
    expect(taskRepo.save).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it('does not update a soft-deleted task', async () => {
    taskRepo.findByIdForOrganization.mockResolvedValue(
      createTask({ isDeleted: true }),
    );

    const result = await useCase.execute({
      taskId,
      orgId: organizationId,
      status: 'DONE',
    });

    expect(result.isFailure).toBe(true);
    expect(taskRepo.save).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it('retains a defensive organization check if a repository returns a foreign task', async () => {
    taskRepo.findByIdForOrganization.mockResolvedValue(
      createTask({ orgId: 'org-b' }),
    );

    const result = await useCase.execute({
      taskId,
      orgId: organizationId,
      status: 'IN_PROGRESS',
    });

    expect(result.isFailure).toBe(true);
    expect(taskRepo.save).not.toHaveBeenCalled();
  });
});
