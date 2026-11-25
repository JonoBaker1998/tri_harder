import pytest

from tri.model import Plan, Proposal, Session
from tri.plan import ProposalError, apply_proposal, decide
from tri.store import Store


def s(id, day, sport="run", minutes=45):
    return Session(id, day, sport, "easy", id, minutes)


def prop(kind, target=None, payload=None, id="p1"):
    return Proposal(id, "2026-11-29T20:00:00", kind, target, payload or {}, "because", "pending", None)


BASE = Plan(None, [], [s("mon", "2026-11-30"), s("tue", "2026-12-01"), s("next", "2026-12-08")])


def test_replace_week():
    new = {"week": "2026-W49", "sessions": [s("new", "2026-12-02", "bike", 60).to_dict()]}
    out = apply_proposal(BASE, prop("replace_week", payload=new))
    assert [x.id for x in out.sessions] == ["new", "next"]  # kept in date order


def test_add_remove_modify():
    out = apply_proposal(BASE, prop("add", payload=s("x", "2026-12-03").to_dict()))
    assert "x" in [x.id for x in out.sessions]
    out = apply_proposal(BASE, prop("remove", target="tue"))
    assert [x.id for x in out.sessions] == ["mon", "next"]
    out = apply_proposal(BASE, prop("modify", target="mon", payload={"duration_min": 30, "type": "tempo"}))
    m = next(x for x in out.sessions if x.id == "mon")
    assert (m.duration_min, m.type, m.sport) == (30, "tempo", "run")
    assert next(x for x in BASE.sessions if x.id == "mon").duration_min == 45  # input untouched


def test_replace_plan():
    new = Plan("r1", [], [s("only", "2026-12-01")]).to_dict()
    out = apply_proposal(BASE, prop("replace_plan", payload=new))
    assert out.goal_race_id == "r1" and [x.id for x in out.sessions] == ["only"]


def test_modify_missing_target_raises():
    with pytest.raises(ProposalError):
        apply_proposal(BASE, prop("modify", target="ghost", payload={"duration_min": 1}))
    with pytest.raises(ProposalError):
        apply_proposal(BASE, prop("remove", target="ghost"))


def test_decide_accept_then_twice_raises(tmp_path):
    st = Store(tmp_path)
    st.save_plan(BASE)
    st.save_proposals("2026-W49", [prop("remove", target="tue")])
    p = decide(st, "2026-W49", "p1", True, "2026-11-29T21:00:00")
    assert p.status == "accepted" and p.decided_at == "2026-11-29T21:00:00"
    assert "tue" not in [x.id for x in st.plan().sessions]
    with pytest.raises(ProposalError):
        decide(st, "2026-W49", "p1", False, "2026-11-29T21:01:00")


def test_decide_reject_leaves_plan(tmp_path):
    st = Store(tmp_path)
    st.save_plan(BASE)
    st.save_proposals("2026-W49", [prop("remove", target="tue")])
    assert decide(st, "2026-W49", "p1", False, "t").status == "rejected"
    assert st.plan().to_dict() == BASE.to_dict()


def test_decide_unknown_proposal_raises(tmp_path):
    with pytest.raises(ProposalError):
        decide(Store(tmp_path), "2026-W49", "nope", True, "t")
