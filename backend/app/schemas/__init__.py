from app.schemas.user import UserCreate, UserResponse, UserRoleUpdate, UserUpdate
from app.schemas.component import ComponentCreate, ComponentResponse, ComponentAvailableResponse, QuantityResponse
from app.schemas.reservation import ReservationCreate, ReservationResponse
from app.schemas.password_reset import RecuperacaoSenha, RedefinirSenha
from app.schemas.waiting_list import WaitingListCreate, WaitingListResponse
from app.schemas.student import StudentResponse
from .professor import ProfessorResponse
from .tae import TaeResponse