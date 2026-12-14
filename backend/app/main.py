from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

import asyncio

from contextlib import asynccontextmanager

from app.tasks import monitorar_atrasos

from pathlib import Path

from app.core.config import settings

from app.routers import (
    users_router,
    auth_router,
    component_router,
    reservation_router,
    waiting_list_router,
    student_router,
    professor_router,
    tae_router
)

BASE_DIR = Path(__file__).resolve().parent.parent

MEDIA_DIR = BASE_DIR / "media"

EQUIPAMENTOS_DIR = MEDIA_DIR / "equipamentos"

EQUIPAMENTOS_DIR.mkdir(
    parents=True,
    exist_ok=True
)

@asynccontextmanager
async def lifespan(app: FastAPI):
    parar = asyncio.Event()
    tarefa = asyncio.create_task(
        monitorar_atrasos(parar)
    )
    try:
        yield
    finally:
        parar.set()
        await tarefa

app = FastAPI(
    title="ALMOXARIFADO LABORATÓRIO DE ENERGIA E CONTROLE",
    version="0.0.1",
    lifespan=lifespan
)


origins = [
    settings.FRONTEND_URL.rstrip("/"),
    "http://localhost:8081",
    "http://127.0.0.1:8081",
    "http://localhost:5500",
    "http://127.0.0.1:5500"
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)



app.mount(

    "/media",

    StaticFiles(directory=str(MEDIA_DIR)),

    name="media"

)

# ==========================================
# ROTAS DA APLICAÇÃO
# ==========================================

app.include_router(auth_router)

app.include_router(users_router)

app.include_router(component_router)

app.include_router(reservation_router)

app.include_router(waiting_list_router)

app.include_router(student_router)

app.include_router(professor_router)

app.include_router(tae_router)