# AIBOM — AI 자산 목록 (모델·데이터·학습 스크립트)

NARA-AI 저장소가 로드하는 AI 모델과 그 출처를 한 곳에 적는다. `from_pretrained(` 로
모델을 직접 읽는 지점(아래 "코드 위치")은 이 목록을 근거로 관리한다.

| 자산 | 출처 / 식별자 | 쓰임 | 코드 위치 |
|---|---|---|---|
| EXAONE 3.5 7.8B Instruct | Hugging Face `LGAI-EXAONE/EXAONE-3.5-7.8B-Instruct` (LG AI Research, 모델 카드 라이선스 따름 — 상업 이용은 별도 협의) | SFT/DPO 파인튜닝 기본 모델, 기록물 분류·메타데이터·비밀해제 | `src/pipeline/train/sft_trainer.py` (`SFTConfig.base_model`), `src/pipeline/train/dpo_trainer.py` |
| nara-sft-v1 | 로컬 체크포인트 `checkpoints/nara-sft-v1` (위 SFT 산출물) | DPO 기본 모델 | `src/pipeline/train/dpo_trainer.py` (`DPOConfig.base_model`) |
| BGE-M3 Korean | Hugging Face `upskyy/bge-m3-korean` (568M, 1024차원) | 임베딩 검색 | `config/settings.py` (`EMBEDDING_MODEL`), `infra/docker/docker-compose.yml` (`MODEL_NAME`) |
| nara-classifier-v1 | 자체 서빙 이름 (vLLM OpenAI 호환 엔드포인트 `127.0.0.1:8000/v1`) | 분류·요약 추론 | `config/settings.py` (`SERVED_MODEL_NAME`) |

## 운영 메모

- 모델 식별자는 설정(config)으로 주입한다 — 코드에 임의의 허브 주소를 하드코딩하지 않는다.
- `AutoModelForCausalLM.from_pretrained(..., trust_remote_code=True)` 는 Hugging Face 모델 저장소의
  원격 코드 실행을 허용한다. 신뢰한 저장소(위 표)에만 쓰고, 새 모델을 추가할 때는 이 표에
  출처·라이선스·리비전을 먼저 적는다.
- 모델 가중치는 저장소에 커밋하지 않는다(`checkpoints/`·`models/` 는 로컬 산출물).
