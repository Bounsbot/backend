// import { User } from 'src/typeorm/entities/User.entity';
import { User } from 'src/users/schemas/user.schema';
import {
  UserDetails,
} from '../../utils/types';

export interface IAuthService {
  validateUser(details: UserDetails): Promise<User>;
  createUser(details: UserDetails): Promise<User>;
  updateUser(details: UserDetails): Promise<User>;
}
