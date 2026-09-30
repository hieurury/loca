import { Injectable, ExecutionContext } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * OptionalJwtAuthGuard - JWT tuy chon
 *
 * Neu request co Bearer token hop le -> passport dien user vao request.user.
 * Neu khong co token hoac token het han / khong hop le -> request.user = undefined.
 * Trong ca hai truong hop, guard luon tra ve true (khong chan request).
 *
 * Dung cho cac endpoint public nhung can biet user la ai neu da dang nhap,
 * vi du: GET /services/:id (kiem tra quyen xem dich vu chua duyet).
 */
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  canActivate(context: ExecutionContext) {
    return super.canActivate(context);
  }

  // Ghi de handleRequest: khong throw loi khi token vang hoac het han
  handleRequest<TUser = any>(err: any, user: TUser): TUser | undefined {
    // err = loi JWT; user = undefined neu khong co/het han token
    // Tra ve user neu co, undefined neu khong co token -> khong throw
    return user || undefined;
  }
}
