import type { PrismaService } from '../../../../core/infrastructure/prisma/prisma.service';
import { PrismaTaskRepository } from './prisma-task.repository';

describe('PrismaTaskRepository', () => {
  it('scopes organization-aware task lookup by task and organization ids', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const prisma = {
      task: {
        findFirst,
      },
    } as unknown as PrismaService;
    const repository = new PrismaTaskRepository(prisma);

    await repository.findByIdForOrganization('task-b', 'org-a');

    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'task-b',
          orgId: 'org-a',
        },
      }),
    );
  });
});
