import { Button } from '../components/Controls';
import { useLayoutEffect, useState } from 'react';
import { clearSession, useStudio } from '../sessionStore';
import { useNavigate } from 'react-router';
import './home.css';

function Example() {
  const [plan, showPlan] = useState(false);
  return <figure className="sample" aria-label="상담 예시">
    <figcaption>상담 예시</figcaption>
    <div className="sample-switch" role="group" aria-label="예시 선택">
      <Button aria-pressed={!plan} onClick={() => showPlan(false)}>결과 해석</Button>
      <Button aria-pressed={plan} onClick={() => showPlan(true)}>첫 주 계획</Button>
    </div>
    <div className="sample-content" aria-live="polite">
      {plan ? <>
        <h2>집에서 12분이면 뭘 할 수 있나요?</h2>
        <div className="routine">
          <b>월 · 금</b><span>의자 일어나기 · 벽 밀기</span><strong>11분</strong>
        </div>
        <p>두 동작을 한 세트씩 하면 준비와 휴식, 마무리까지 11분이에요.</p>
      </> : <>
        <h2>체지방량과 체지방률은 어떻게 달라요?</h2>
        <div className="composition">
          <span>체지방량 <b>18 kg</b></span><span>체중 <b>72 kg</b></span>
          <div><i /></div>
        </div>
        <p>체중 72kg 중 지방이 18kg이에요. 이 비율을 백분율로 나타낸 <strong>25%</strong>가 체지방률이에요.</p>
      </>}
    </div>
  </figure>;
}

export function HomePage() {
  useLayoutEffect(clearSession, []);
  const navigate = useNavigate();
  return <main className="home">
    <div className="intro">
      <h1 tabIndex={-1}>인바디 결과로<br/><em>첫 주 운동</em> 정하기</h1>
      <p>내 수치를 이해하고, 목표와 일정에 맞춰<br/>운동 계획을 세워 보세요.</p>
      <Button variant="primary" className="launch" onClick={() => {
        useStudio.setState({started:true});
        navigate('/report');
      }}>
        내 결과지로 시작하기
        <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 12h16m-7-7 7 7-7 7"/>
        </svg>
      </Button>
      <small>입력 내용은 이 탭에 저장되며 처음으로 돌아오면 지워집니다.</small>
    </div>
    <Example/>
  </main>;
}
