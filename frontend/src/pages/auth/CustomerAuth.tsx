/**
 * Customer sign-in and registration share one frame: `/login` and `/register`
 * both render this component. Both forms stay mounted in the same card (see
 * AuthShell panes), so moving between them never resizes or moves anything.
 */
import { Link, useLocation } from 'react-router-dom';
import { LoginForm } from '../Login';
import { RegisterForm } from '../Register';
import { AuthShell } from './AuthShell';

const PHOTO = '/vehicles/crawl/vf9/vf9_bottom_banner.webp';

export function CustomerAuth() {
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  const carry = from ? { from } : undefined;
  const register = location.pathname.startsWith('/register');

  return (
    <AuthShell
      image={PHOTO}
      imageAlt="VinFast VF 9 trên cao tốc lúc hoàng hôn"
      tone="dark"
      size="wide"
      eyebrow={register ? 'Tạo tài khoản' : 'Tài khoản V-Showroom'}
      title={register ? <>Hành trình xanh<br />bắt đầu từ đây.</> : <>Chào mừng bạn<br />quay lại.</>}
      activeKey={register ? 'register' : 'login'}
      panes={[
        {
          key: 'login',
          formTitle: 'Đăng nhập',
          formLede: 'Dành cho khách hàng VinFast.',
          footer: <>Chưa có tài khoản? <Link to="/register" state={carry}>Đăng ký ngay</Link></>,
          // Remounted on each arrival at /login so a fresh registration pre-fills the identifier.
          content: <LoginForm key={register ? 'login' : location.key} active={!register} />,
        },
        {
          key: 'register',
          formTitle: 'Đăng ký tài khoản',
          formLede: 'Thông tin liên hệ giúp tư vấn viên hỗ trợ bạn nhanh hơn.',
          footer: <>Đã có tài khoản? <Link to="/login" state={carry}>Đăng nhập</Link></>,
          content: <RegisterForm active={register} />,
        },
      ]}
    />
  );
}
