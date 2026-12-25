#![cfg(test)]

use super::*;
use revenue_oracle::{RevenueOracle, RevenueOracleClient};
use soroban_sdk::testutils::Address as _;
use wpt_token::{WptToken, WptTokenClient};

struct Ctx<'a> {
    admin: Address,
    a: Address,
    b: Address,
    wpt: WptTokenClient<'a>,
    vnd: WptTokenClient<'a>,
    orc: RevenueOracleClient<'a>,
    dist: ProfitDistributorPullClient<'a>,
}

fn setup(env: &Env, treasury: i128) -> Ctx<'static> {
    let admin = Address::generate(env);

    let wpt_id = env.register(WptToken, ());
    let wpt = WptTokenClient::new(env, &wpt_id);
    wpt.initialize(
        &admin,
        &7u32,
        &soroban_sdk::String::from_str(env, "Wind Project Token"),
        &soroban_sdk::String::from_str(env, "WPT"),
    );

    let vnd_id = env.register(WptToken, ());
    let vnd = WptTokenClient::new(env, &vnd_id);
    vnd.initialize(
        &admin,
        &7u32,
        &soroban_sdk::String::from_str(env, "Tokenized VND"),
        &soroban_sdk::String::from_str(env, "VNDB"),
    );

    let orc_id = env.register(RevenueOracle, ());
    let orc = RevenueOracleClient::new(env, &orc_id);
    orc.initialize(&admin, &admin);

    let dist_id = env.register(ProfitDistributorPull, ());
    let dist = ProfitDistributorPullClient::new(env, &dist_id);
    dist.initialize(&admin, &wpt_id, &vnd_id, &orc_id);

    let a = Address::generate(env);
    let b = Address::generate(env);

    for who in [&a, &b, &dist_id] {
        wpt.set_authorized(who, &true);
        vnd.set_authorized(who, &true);
    }

    wpt.mint(&a, &700);
    wpt.mint(&b, &300);
    if treasury > 0 {
        vnd.mint(&dist_id, &treasury);
    }

    Ctx { admin, a, b, wpt, vnd, orc, dist }
}

#[test]
fn p7_1_report_then_finalize_locks_revenue() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 1_000_000);

    c.orc.report(&1u32, &1_000_000);
    assert!(!c.orc.is_finalized(&1u32), "chưa finalize thì chưa khóa");

    c.orc.finalize(&1u32);
    assert!(c.orc.is_finalized(&1u32));
    assert_eq!(c.orc.get(&1u32), Some(1_000_000));
}

#[test]
fn p7_2_report_after_finalize_rejected() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 1_000_000);

    c.orc.report(&1u32, &1_000_000);
    c.orc.finalize(&1u32);

    assert!(c.orc.try_report(&1u32, &2_000_000).is_err());
}

#[test]
fn p7_3_finalize_without_report_rejected() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 1_000_000);

    assert!(c.orc.try_finalize(&7u32).is_err());
}

#[test]
fn p7_4_open_period_snapshots_supply() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 1_000_000);

    c.orc.report(&1u32, &1_000_000);
    c.orc.finalize(&1u32);
    let info = c.dist.open_period(&1u32);

    assert_eq!(info.total_revenue, 1_000_000);
    assert_eq!(info.total_supply, 1_000, "700 + 300");
    assert_eq!(info.claimed_total, 0);
}

#[test]
fn p7_5_open_period_requires_finalized_revenue() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 1_000_000);

    c.orc.report(&1u32, &1_000_000);
    assert!(
        c.dist.try_open_period(&1u32).is_err(),
        "phải lỗi RevenueNotFinalized"
    );
}

#[test]
fn p7_6_open_period_twice_rejected() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 1_000_000);

    c.orc.report(&1u32, &1_000_000);
    c.orc.finalize(&1u32);
    c.dist.open_period(&1u32);

    assert!(
        c.dist.try_open_period(&1u32).is_err(),
        "phải lỗi PeriodAlreadyOpen"
    );
}

#[test]
fn p7_7_open_period_with_zero_supply_rejected() {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);

    let wpt_id = env.register(WptToken, ());
    let wpt = WptTokenClient::new(&env, &wpt_id);
    wpt.initialize(
        &admin,
        &7u32,
        &soroban_sdk::String::from_str(&env, "WPT"),
        &soroban_sdk::String::from_str(&env, "WPT"),
    );
    let vnd_id = env.register(WptToken, ());
    let vnd = WptTokenClient::new(&env, &vnd_id);
    vnd.initialize(
        &admin,
        &7u32,
        &soroban_sdk::String::from_str(&env, "VNDB"),
        &soroban_sdk::String::from_str(&env, "VNDB"),
    );
    let orc_id = env.register(RevenueOracle, ());
    let orc = RevenueOracleClient::new(&env, &orc_id);
    orc.initialize(&admin, &admin);
    let dist_id = env.register(ProfitDistributorPull, ());
    let dist = ProfitDistributorPullClient::new(&env, &dist_id);
    dist.initialize(&admin, &wpt_id, &vnd_id, &orc_id);

    orc.report(&1u32, &1_000_000);
    orc.finalize(&1u32);

    assert!(dist.try_open_period(&1u32).is_err(), "phải lỗi ZeroSupply");
}

#[test]
fn p7_8_share_follows_snapshot_not_current_balance() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 1_000_000);

    c.orc.report(&1u32, &1_000_000);
    c.orc.finalize(&1u32);
    c.dist.open_period(&1u32);

    c.wpt.transfer(&c.a, &c.b, &700);
    assert_eq!(c.wpt.balance(&c.a), 0);

    assert_eq!(c.dist.preview_claim(&1u32, &c.a), 700_000);
    assert_eq!(c.dist.preview_claim(&1u32, &c.b), 300_000);
}

#[test]
fn p7_9_claim_pays_correct_amount() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 1_000_000);

    c.orc.report(&1u32, &1_000_000);
    c.orc.finalize(&1u32);
    c.dist.open_period(&1u32);

    assert_eq!(c.dist.claim(&1u32, &c.a), 700_000);
    assert_eq!(c.dist.claim(&1u32, &c.b), 300_000);

    assert_eq!(c.vnd.balance(&c.a), 700_000);
    assert_eq!(c.vnd.balance(&c.b), 300_000);
}

#[test]
fn p7_10_double_claim_rejected() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 1_000_000);

    c.orc.report(&1u32, &1_000_000);
    c.orc.finalize(&1u32);
    c.dist.open_period(&1u32);
    c.dist.claim(&1u32, &c.a);

    assert!(
        c.dist.try_claim(&1u32, &c.a).is_err(),
        "phải lỗi AlreadyClaimed"
    );
    assert!(c.dist.has_claimed(&1u32, &c.a));
    assert_eq!(c.vnd.balance(&c.a), 700_000, "không trả thêm lần hai");
}

#[test]
fn p7_11_claim_on_unopened_period_rejected() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 1_000_000);

    assert!(
        c.dist.try_claim(&9u32, &c.a).is_err(),
        "phải lỗi PeriodNotOpen"
    );
}

#[test]
fn p7_12_insufficient_treasury_rejected() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 1_000);

    c.orc.report(&1u32, &1_000_000);
    c.orc.finalize(&1u32);
    c.dist.open_period(&1u32);

    assert!(
        c.dist.try_claim(&1u32, &c.a).is_err(),
        "phải lỗi InsufficientTreasury"
    );
    assert!(
        !c.dist.has_claimed(&1u32, &c.a),
        "thất bại thì KHÔNG được đánh dấu đã nhận"
    );
}

#[test]
fn p7_13_non_holder_gets_nothing() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 1_000_000);
    let outsider = Address::generate(&env);

    c.orc.report(&1u32, &1_000_000);
    c.orc.finalize(&1u32);
    c.dist.open_period(&1u32);

    assert_eq!(c.dist.preview_claim(&1u32, &outsider), 0);
}

#[test]
fn p7_14_period_info_readable() {
    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 1_000_000);

    assert!(c.dist.period_info(&1u32).is_none(), "chưa mở thì rỗng");

    c.orc.report(&1u32, &1_000_000);
    c.orc.finalize(&1u32);
    c.dist.open_period(&1u32);

    let info = c.dist.period_info(&1u32).unwrap();
    assert_eq!(info.total_supply, 1_000);
    let _ = c.admin;
}

#[test]
fn p7_15_period_survives_long_gap_between_open_and_claim() {
    use soroban_sdk::testutils::Ledger as _;

    let env = Env::default();
    env.mock_all_auths();
    let c = setup(&env, 1_000_000);

    c.orc.report(&1u32, &1_000_000);
    c.orc.finalize(&1u32);
    c.dist.open_period(&1u32);

    env.ledger().with_mut(|l| {
        l.sequence_number += 60 * 17_280;
    });

    assert_eq!(
        c.dist.claim(&1u32, &c.a),
        700_000,
        "dữ liệu kỳ bị lưu trữ giữa chừng: cần tăng ngưỡng extend_ttl"
    );
}
