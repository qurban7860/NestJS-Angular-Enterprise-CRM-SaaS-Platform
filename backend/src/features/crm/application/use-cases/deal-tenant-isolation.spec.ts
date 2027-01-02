import { Deal } from '../../domain/entities/deal.entity';
import type { ICRMRepository } from '../../domain/repositories/crm.repository.interface';
import { DeleteDealUseCase } from './delete-deal.use-case';
import { GetDealUseCase } from './get-deal.use-case';
import { ListDealsUseCase } from './list-deals.use-case';

const createDeal = (orgId: string, isDeleted = false): Deal =>
  Deal.create({
    title: 'Renewal',
    valueAmount: 100,
    valueCurrency: 'USD',
    stage: 'PROSPECTING',
    orgId,
    ownerId: 'owner-' + orgId,
    isDeleted,
  }).getValue();

const createRepository = (deal: Deal | null) => {
  const findDealById: jest.MockedFunction<ICRMRepository['findDealById']> =
    jest.fn();
  findDealById.mockResolvedValue(deal);

  const findDealsByOrgId: jest.MockedFunction<
    ICRMRepository['findDealsByOrgId']
  > = jest.fn();
  findDealsByOrgId.mockResolvedValue(deal ? [deal] : []);

  const saveDeal: jest.MockedFunction<ICRMRepository['saveDeal']> = jest.fn();
  saveDeal.mockResolvedValue(undefined);

  return {
    repository: {
      findDealById,
      findDealsByOrgId,
      saveDeal,
    } as unknown as ICRMRepository,
    findDealById,
    findDealsByOrgId,
    saveDeal,
  };
};

describe('deal tenant isolation', () => {
  const organizationA = 'org-a';
  const organizationB = 'org-b';

  it('rejects a deal returned from another organization', async () => {
    const foreignDeal = createDeal(organizationB);
    const { repository, findDealById } = createRepository(foreignDeal);

    const result = await new GetDealUseCase(repository).execute({
      id: foreignDeal.id,
      orgId: organizationA,
    });

    expect(findDealById).toHaveBeenCalledWith(foreignDeal.id, organizationA);
    expect(result.isFailure).toBe(true);
    expect(result.error).toBe('Deal not found or access denied');
  });

  it('rejects a soft-deleted deal', async () => {
    const deal = createDeal(organizationA, true);
    const { repository } = createRepository(deal);

    const result = await new GetDealUseCase(repository).execute({
      id: deal.id,
      orgId: organizationA,
    });

    expect(result.isFailure).toBe(true);
    expect(result.error).toBe('Deal not found or access denied');
  });

  it('allows an organization to read its own deal', async () => {
    const deal = createDeal(organizationA);
    const { repository, findDealById } = createRepository(deal);

    const result = await new GetDealUseCase(repository).execute({
      id: deal.id,
      orgId: organizationA,
    });

    expect(findDealById).toHaveBeenCalledWith(deal.id, organizationA);
    expect(result.isSuccess).toBe(true);
    expect(result.getValue().id).toBe(deal.id);
  });

  it('does not delete a deal from another organization', async () => {
    const foreignDeal = createDeal(organizationB);
    const { repository, findDealById, saveDeal } =
      createRepository(foreignDeal);

    const result = await new DeleteDealUseCase(repository).execute({
      id: foreignDeal.id,
      orgId: organizationA,
    });

    expect(findDealById).toHaveBeenCalledWith(foreignDeal.id, organizationA);
    expect(result.isFailure).toBe(true);
    expect(saveDeal).not.toHaveBeenCalled();
    expect(foreignDeal.isDeleted).toBe(false);
  });

  it('allows an organization to delete its own deal', async () => {
    const deal = createDeal(organizationA);
    const { repository, saveDeal } = createRepository(deal);

    const result = await new DeleteDealUseCase(repository).execute({
      id: deal.id,
      orgId: organizationA,
    });

    expect(result.isSuccess).toBe(true);
    expect(deal.isDeleted).toBe(true);
    expect(saveDeal).toHaveBeenCalledWith(deal);
  });

  it('requests and returns the current organization listing', async () => {
    const deal = createDeal(organizationA);
    const { repository, findDealsByOrgId } = createRepository(deal);

    const result = await new ListDealsUseCase(repository).execute(
      organizationA,
    );

    expect(findDealsByOrgId).toHaveBeenCalledWith(organizationA);
    expect(result.isSuccess).toBe(true);
    expect(result.getValue().map(({ id }) => id)).toEqual([deal.id]);
  });
});
