import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { CreateTaskCommentUseCase } from '../../application/use-cases/create-comment.use-case';
import { ListTaskCommentsUseCase } from '../../application/use-cases/list-comments.use-case';
import {
  CreateCommentDto,
  CommentResponseDto,
} from '../../application/dtos/comment.dto';
import { CurrentUser } from '../../../../core/presentation/decorators/current-user.decorator';
import { PermissionsGuard } from '../../../rbac/presentation/guards/permissions.guard';
import { RequirePermissions } from '../../../rbac/presentation/decorators/require-permissions.decorator';
import { BusinessException } from '../../../../core/application/exceptions/business.exception';

interface AuthenticatedUser {
  id: string;
  orgId: string;
}

@ApiTags('Task Comments')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@Controller('tasks/:taskId/comments')
export class TaskCommentsController {
  constructor(
    private readonly createCommentUseCase: CreateTaskCommentUseCase,
    private readonly listCommentsUseCase: ListTaskCommentsUseCase,
  ) {}

  @Get()
  @RequirePermissions('tasks:read')
  @ApiOperation({ summary: 'List all comments for a task' })
  @ApiResponse({ status: 200, type: [CommentResponseDto] })
  async findAll(
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const result = await this.listCommentsUseCase.execute({
      taskId,
      orgId: user.orgId,
    });
    if (result.isFailure) {
      throw new BusinessException(result.error!);
    }
    return result.getValue();
  }

  @Post()
  @RequirePermissions('tasks:write')
  @ApiOperation({ summary: 'Add a comment to a task' })
  @ApiResponse({ status: 201, type: CommentResponseDto })
  async create(
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() dto: CreateCommentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const result = await this.createCommentUseCase.execute({
      taskId,
      orgId: user.orgId,
      authorId: user.id,
      content: dto.content,
    });

    if (result.isFailure) {
      throw new BusinessException(result.error!);
    }
    return result.getValue();
  }
}
